import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import {
  isOrderStatus,
  ORDER_STATUS_LABELS,
  resolveOrderTransition,
  serialiseOrder,
} from "../../lib/orders.js";
import { queueOrderStatusUpdate } from "../../lib/email/events.js";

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
      select: { id: true, status: true },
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
      ORDER_STATUS_LABELS[next] ||
      "Status updated";

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: next,
        events: {
          create: { status: next, actor: "ADMIN", message },
        },
      },
      include: ORDER_INCLUDE,
    });

    // Tell the customer their order moved. Respects their preference and is
    // idempotent per order + status, so a repeated admin call cannot spam.
    await queueOrderStatusUpdate(updated, next, message);

    return res.status(200).json({
      success: true,
      message: "Order updated",
      data: serialiseOrder(updated),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};
