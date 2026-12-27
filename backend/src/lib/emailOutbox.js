import prisma from "../../PrismaClient.js";
import { ORDER_STATUS_LABELS } from "./orders.js";

/**
 * Transactional email outbox.
 *
 * This project has no mail provider configured, so order emails are written to
 * the `EmailLog` table and left `QUEUED` for a future worker to drain. The
 * important property is idempotency: every logical email has a unique
 * `dedupeKey`, so retrying a status change or a webhook can never enqueue the
 * same shipment/delivery notice twice.
 *
 * Like notifications, enqueueing never throws — a mail-side failure must not
 * roll back the order change that triggered it.
 */

export const EMAIL_TYPES = ["ORDER_SHIPPED", "ORDER_DELIVERED"];

/** In tests the outbox is skipped unless a test explicitly forces it. */
export const emailOutboxEnabled = () =>
  process.env.NODE_ENV !== "test" || process.env.EMAIL_OUTBOX_FORCE === "1";

const clean = (value, max) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

/**
 * Writes one email row to the outbox, idempotently.
 *
 * @returns {Promise<object|null>} the created row, or null when skipped/duplicate
 */
export const queueEmail = async ({
  orderId = null,
  type,
  recipient = null,
  subject,
  body = null,
  dedupeKey = null,
} = {}) => {
  if (!emailOutboxEnabled()) return null;
  if (!EMAIL_TYPES.includes(type)) return null;

  const to = clean(recipient, 160);
  const cleanSubject = clean(subject, 200);
  if (!to || !cleanSubject) return null;

  const record = {
    type,
    recipient: to,
    subject: cleanSubject,
  };
  if (orderId) record.orderId = String(orderId);
  if (body) record.body = String(body).slice(0, 4000);
  if (dedupeKey) record.dedupeKey = clean(dedupeKey, 200);

  try {
    const client = prisma.emailLog;
    // Defensive: a mock or an older client may not expose the model.
    if (!client || typeof client.create !== "function") return null;
    return await client.create({ data: record });
  } catch (error) {
    if (error?.code === "P2002") return null; // already enqueued
    console.error(
      "[email-outbox] could not enqueue email:",
      error?.message || error,
    );
    return null;
  }
};

/** Builds the subject/body for a shipment or delivery email. */
export const buildOrderStatusEmail = (order = {}, status) => {
  const orderNumber = order.orderNumber || order.id || "your order";
  const name = order.customerName ? `Hi ${order.customerName}, ` : "";
  const shipment = order.shipment || order;
  const courier = shipment.courierName || null;
  const tracking = shipment.trackingNumber || null;
  const trackingUrl = shipment.trackingUrl || null;
  const eta = formatDate(shipment.estimatedDelivery);

  if (status === "SHIPPED") {
    const lines = [
      `${name}good news — order ${orderNumber} has shipped.`,
      courier ? `Courier: ${courier}` : null,
      tracking ? `Tracking number: ${tracking}` : null,
      trackingUrl ? `Track your parcel: ${trackingUrl}` : null,
      eta ? `Estimated delivery: ${eta}` : null,
      "You can follow every step from your Shopper account.",
    ].filter(Boolean);
    return {
      type: "ORDER_SHIPPED",
      subject: `Your Shopper order ${orderNumber} has shipped`,
      body: lines.join("\n"),
    };
  }

  if (status === "DELIVERED") {
    return {
      type: "ORDER_DELIVERED",
      subject: `Your Shopper order ${orderNumber} was delivered`,
      body: [
        `${name}order ${orderNumber} has been delivered.`,
        "We hope you love it. If anything is not right, you can request a return within 7 days.",
      ].join("\n"),
    };
  }

  return null;
};

/**
 * Enqueues the shipment/delivery email for a status change.
 * Dedupe key is per order + status, so a repeated update is a no-op.
 */
export const queueOrderStatusEmail = async (order = {}, status) => {
  const email = order.email;
  if (!email) return null;
  const built = buildOrderStatusEmail(order, status);
  if (!built) return null;

  return queueEmail({
    orderId: order.id,
    type: built.type,
    recipient: email,
    subject: built.subject,
    body: built.body,
    dedupeKey: `order:${order.id}:${status}`,
  });
};

export const emailTypeLabel = (type) => {
  switch (type) {
    case "ORDER_SHIPPED":
      return "Shipment";
    case "ORDER_DELIVERED":
      return "Delivery";
    default:
      return ORDER_STATUS_LABELS[type] || type;
  }
};
