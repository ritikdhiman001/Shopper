import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import PDFKit from "pdfkit";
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
export const getOrderInvoice = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const isAdmin = req.user?.role === "ADMIN";
    const isOwner = Boolean(req.user?.id) && order.userId === req.user.id;
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    const safeNumber = (value) => {
      const number = Number(value);
      return Number.isFinite(number) ? number : 0;
    };
    const formatCurrency = (value) => `₹${safeNumber(value).toFixed(2)}`;
    const invoiceNumber = `INV-${order.orderNumber}`;
    const safeFilename = String(order.orderNumber || order.id).replace(/[^a-z0-9_-]/gi, "-");

    const doc = new PDFKit({
      margin: 40,
      size: "A4",
      info: { Title: `Invoice ${invoiceNumber}` },
    });
    const buffer = await new Promise((resolve, reject) => {
      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const pageWidth = doc.page.width - 80;
      const headerHeight = 60;
      const drawHeader = () => {
        doc.fillColor("#ff5a1f").rect(40, 40, pageWidth, headerHeight).fill();
        doc.fillColor("#fff").font("Helvetica-Bold").fontSize(22).text("Shopper", 60, 52);
        doc.fontSize(12).text("ORDER INVOICE", 60, 78);
        doc.font("Helvetica").fontSize(9)
          .text(`Invoice #${invoiceNumber}`, 40, 52, { width: pageWidth - 20, align: "right" })
          .text(`Date: ${new Date(order.createdAt).toLocaleDateString()}`, 40, 68, { width: pageWidth - 20, align: "right" });
      };

      drawHeader();
      doc.fillColor("#212121").font("Helvetica").fontSize(9);
      doc.text(`Order ID: ${order.orderNumber || order.id}`, 40, 112);
      doc.text(`Customer: ${order.customerName || "Guest"}`, 40, 128);
      doc.text(`Email: ${order.email || "-"}`, 40, 144);
      doc.text(`Phone: ${order.phone || "-"}`, 40, 160);
      doc.text(`Billing Address: ${order.address || "-"}`, 40, 176, { width: pageWidth });
      doc.text(`Shipping Address: ${order.address || "-"}`, 40, 192, { width: pageWidth });

      const tableTop = 220;
      const rowHeight = 18;
      const colProduct = 40;
      const colQty = 320;
      const colPrice = 360;
      const colTotal = 460;
      let rowY = tableTop;

      const drawTableHeader = (y) => {
        doc.fillColor("#ff5a1f").rect(40, y - 4, pageWidth, 22).fill();
        doc.fillColor("#fff").font("Helvetica-Bold").fontSize(9);
        doc.text("Product", colProduct + 6, y, { width: 270 });
        doc.text("Qty", colQty, y, { width: 35, align: "right" });
        doc.text("Unit Price", colPrice, y, { width: 95, align: "right" });
        doc.text("Total", colTotal, y, { width: 55, align: "right" });
      };

      drawTableHeader(rowY);
      rowY += 28;

      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach((item, index) => {
        if (rowY + rowHeight > doc.page.height - 140) {
          doc.addPage();
          drawHeader();
          rowY = 112;
          drawTableHeader(rowY);
          rowY += 28;
        }

        if (index % 2 === 1) {
          doc.fillColor("#f5f5f5").rect(40, rowY - 4, pageWidth, rowHeight).fill();
        }
        const price = safeNumber(item.price);
        const quantity = Math.max(1, Math.trunc(safeNumber(item.qty)));
        const lineTotal = item.lineTotal == null ? price * quantity : safeNumber(item.lineTotal);

        doc.fillColor("#212121").font("Helvetica").fontSize(8);
        doc.text(String(item.name || "Unknown"), colProduct + 6, rowY, { width: 270, ellipsis: true });
        doc.text(String(quantity), colQty, rowY, { width: 35, align: "right" });
        doc.text(formatCurrency(price), colPrice, rowY, { width: 95, align: "right" });
        doc.text(formatCurrency(lineTotal), colTotal, rowY, { width: 55, align: "right" });
        rowY += rowHeight;
      });

      if (!items.length) {
        doc.fillColor("#666").fontSize(9).text("No items found.", colProduct + 6, rowY);
        rowY += rowHeight;
      }

      let summaryY = rowY + 16;
      if (summaryY > doc.page.height - 120) {
        doc.addPage();
        drawHeader();
        summaryY = 112;
      }

      doc.fillColor("#212121").font("Helvetica").fontSize(9);
      doc.text(`Subtotal: ${formatCurrency(order.subtotal)}`, 40, summaryY, { align: "right", width: pageWidth });
      doc.text(`Discount: -${formatCurrency(order.discount)}`, 40, summaryY + 16, { align: "right", width: pageWidth });
      doc.text(`Shipping: ${formatCurrency(order.shipping)}`, 40, summaryY + 32, { align: "right", width: pageWidth });
      doc.font("Helvetica-Bold").fontSize(11)
        .text(`Grand Total: ${formatCurrency(order.total)}`, 40, summaryY + 52, { align: "right", width: pageWidth });

      const status = String(order.paymentStatus || "PENDING").toUpperCase();
      doc.fillColor(status === "PAID" ? "#4caf50" : "#ff9800")
        .font("Helvetica-Bold").fontSize(9)
        .text(`STATUS: ${status}`, 40, summaryY + 74, { align: "right", width: pageWidth });

      const footerY = doc.page.height - 70;
      doc.fillColor("#ff5a1f").font("Helvetica-Bold").fontSize(8).text("Shopper", 40, footerY);
      doc.fillColor("#666").font("Helvetica").text("Thank you for your order!", 40, footerY + 12);
      doc.text("Please contact us if you have any questions.", 40, footerY + 24);
      doc.end();
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="invoice-${safeFilename}.pdf"`);
    res.setHeader("Content-Length", buffer.length);
    return res.status(200).send(buffer);
  } catch (error) {
    return sendServerError(res, error);
  }
};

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
