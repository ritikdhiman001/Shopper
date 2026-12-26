import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import {
  describeOrderEvent,
  isOrderStatus,
  normaliseShipmentInput,
  ORDER_STATUS_LABELS,
  resolveOrderTransition,
  serialiseOrder,
  shipmentTimestampPatch,
  shipmentUnchanged,
  SHIPMENT_STATUSES,
} from "../../lib/orders.js";
import { queueOrderStatusEmail } from "../../lib/emailOutbox.js";

/** Relations every order response needs. */
const ORDER_INCLUDE = {
  items: true,
  events: { orderBy: { createdAt: "asc" } },
};

const parsePagination = (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(Math.max(1, Number(query.limit) || 20), 100);
  return { page, limit, skip: (page - 1) * limit };
};

const cleanText = (value, max = 120) =>
  value ? String(value).trim().slice(0, max) : "";

/**
 * GET /api/orders
 *
 * The signed-in customer's order history, newest first.
 */
export const listMyOrders = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = { userId: req.user.id };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      data: orders.map(serialiseOrder),
      pagination: { page, limit, total, hasMore: page * limit < total },
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/**
 * GET /api/orders/:id
 *
 * One order, only when it belongs to the signed-in customer.
 */
export const getMyOrder = async (req, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    return res.status(200).json({ success: true, data: serialiseOrder(order) });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/**
 * GET /api/orders/track?orderNumber=...&email=...
 *
 * Guest tracking: the order number plus the email used at checkout act as the
 * credential. It is rate limited at the route level.
 */
export const trackOrder = async (req, res) => {
  try {
    const orderNumber = cleanText(req.query.orderNumber || req.query.id, 64);
    const email = cleanText(req.query.email, 160).toLowerCase();

    if (!orderNumber || !email) {
      return res.status(400).json({
        success: false,
        message: "Order number and email are required",
      });
    }

    const order = await prisma.order.findFirst({
      where: { orderNumber, email },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    return res.status(200).json({ success: true, data: serialiseOrder(order) });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/**
 * Parses the admin list query into a Prisma where clause.
 * Exported so the behaviour is covered by unit tests.
 */
export const buildAdminOrderQuery = (query = {}) => {
  const where = {};

  const status = String(query.status || "")
    .trim()
    .toUpperCase();
  if (status && status !== "ALL") {
    if (!isOrderStatus(status)) {
      return { error: "Unknown order status" };
    }
    where.status = status;
  }

  const q = cleanText(query.q, 120);
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { checkoutId: { contains: q, mode: "insensitive" } },
      { customerName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { razorpayPaymentId: { contains: q, mode: "insensitive" } },
      { trackingNumber: { contains: q, mode: "insensitive" } },
      { courierName: { contains: q, mode: "insensitive" } },
    ];
  }

  return { where };
};

/**
 * GET /api/admin/orders
 *
 * Paginated, searchable, filterable order list for the admin studio.
 */
export const listAdminOrders = async (req, res) => {
  try {
    const parsed = buildAdminOrderQuery(req.query);
    if (parsed.error) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    const { page, limit, skip } = parsePagination(req.query);

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where: parsed.where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where: parsed.where }),
    ]);

    return res.status(200).json({
      success: true,
      data: orders.map(serialiseOrder),
      pagination: { page, limit, total, hasMore: page * limit < total },
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** GET /api/admin/orders/:id */
export const getAdminOrder = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    return res.status(200).json({ success: true, data: serialiseOrder(order) });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/**
 * PUT /api/admin/orders/:id/status
 *
 * Moves an order forward through its lifecycle and appends a timeline event.
 * A status the order has already passed, or a move out of a terminal state,
 * is refused — delivery state is never set from the customer's browser.
 */
export const updateOrderStatus = async (req, res) => {
  try {
    const requested = String(req.body?.status || "")
      .trim()
      .toUpperCase();

    if (!isOrderStatus(requested)) {
      return res.status(400).json({
        success: false,
        message: "Unknown order status",
      });
    }

    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        email: true,
        customerName: true,
        courierName: true,
        trackingNumber: true,
        trackingUrl: true,
        estimatedDelivery: true,
        shippedAt: true,
        deliveredAt: true,
      },
    });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const next = resolveOrderTransition(order.status, requested);
    if (!next) {
      return res.status(409).json({
        success: false,
        message: `An order cannot move from ${ORDER_STATUS_LABELS[order.status] || order.status} to ${ORDER_STATUS_LABELS[requested] || requested}`,
      });
    }

    const message =
      cleanText(req.body?.message, 200) ||
      describeOrderEvent(next, order) ||
      ORDER_STATUS_LABELS[next] ||
      "Status updated";

    const timestamps = shipmentTimestampPatch(next, order);

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: next,
        ...timestamps,
        events: {
          create: { status: next, actor: "ADMIN", message },
        },
      },
      include: ORDER_INCLUDE,
    });

    // Shipment and delivery emails are deduped by order + status.
    if (updated) await queueOrderStatusEmail(updated, next);

    return res.status(200).json({
      success: true,
      message: "Order updated",
      data: serialiseOrder(updated),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/**
 * PUT /api/admin/orders/:id/shipment
 *
 * Adds or edits the courier, tracking number, tracking link and estimated
 * delivery date. No courier API is called — the admin enters real details.
 * A no-op update does not append a duplicate timeline event.
 */
export const updateOrderShipment = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        email: true,
        customerName: true,
        courierName: true,
        trackingNumber: true,
        trackingUrl: true,
        estimatedDelivery: true,
        shippedAt: true,
        deliveredAt: true,
      },
    });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.status === "CANCELLED") {
      return res.status(409).json({
        success: false,
        message: "Shipment details cannot be added to a cancelled order",
      });
    }

    const parsed = normaliseShipmentInput(req.body);
    if (parsed.error) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    if (shipmentUnchanged(order, parsed.data)) {
      return res.status(200).json({
        success: true,
        message: "Shipment already up to date",
        data: serialiseOrder({ ...order, events: [] }),
      });
    }

    const data = { ...parsed.data };
    // A shipped order must have a hand-off timestamp even if it predates this
    // feature.
    if (SHIPMENT_STATUSES.includes(order.status) && !order.shippedAt) {
      data.shippedAt = new Date();
    }
    if (order.status === "DELIVERED" && !order.deliveredAt) {
      data.deliveredAt = new Date();
    }

    const label = [parsed.data.courierName, parsed.data.trackingNumber]
      .filter(Boolean)
      .join(" · ");
    const message = label
      ? `Shipment details updated · ${label}`
      : "Shipment details updated";

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        ...data,
        events: {
          create: { status: order.status, actor: "ADMIN", message },
        },
      },
      include: ORDER_INCLUDE,
    });

    // If the parcel is already in transit, keep the shipment email in sync.
    if (SHIPMENT_STATUSES.includes(order.status)) {
      await queueOrderStatusEmail(updated, order.status);
    }

    return res.status(200).json({
      success: true,
      message: "Shipment details saved",
      data: serialiseOrder(updated),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};
