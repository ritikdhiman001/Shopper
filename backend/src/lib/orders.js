import prisma from "../../PrismaClient.js";
import { COUNTRIES } from "./validation.js";

/**
 * Order lifecycle rules and the payment → order conversion.
 *
 * An order is only ever created from a settled server-side checkout. The
 * `checkoutId` is unique, so retried checkouts and webhook redeliveries can
 * never turn one payment into two orders.
 */

/**
 * Order persistence is a side effect of a settled payment. In the test
 * environment it is skipped unless explicitly forced, so controller tests that
 * mock the payment models never write orders to a real database.
 */
export const ordersEnabled = () =>
  process.env.NODE_ENV !== "test" || process.env.ORDERS_FORCE === "1";

/** Every status an order can be in, in forward order. */
export const ORDER_FLOW = [
  "PLACED",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

/** The terminal states; nothing moves out of them. */
export const TERMINAL_ORDER_STATUSES = ["DELIVERED", "CANCELLED"];

export const ORDER_STATUSES = [...ORDER_FLOW, "CANCELLED"];

const normaliseStatus = (value) => String(value ?? "").trim().toUpperCase();

export const isOrderStatus = (value) =>
  ORDER_STATUSES.includes(normaliseStatus(value));

/**
 * The next legal status, or null when the move is invalid.
 *
 * Forward jumps are allowed (an admin may confirm and ship in one go), and an
 * order can be cancelled until it has been delivered. Backwards moves and
 * changes out of a terminal state are refused.
 */
export const resolveOrderTransition = (from, to) => {
  const current = normaliseStatus(from);
  const next = normaliseStatus(to);

  if (!ORDER_STATUSES.includes(current) || !ORDER_STATUSES.includes(next)) {
    return null;
  }
  if (current === next || TERMINAL_ORDER_STATUSES.includes(current)) {
    return null;
  }
  if (next === "CANCELLED") return "CANCELLED";

  const currentIndex = ORDER_FLOW.indexOf(current);
  const nextIndex = ORDER_FLOW.indexOf(next);
  if (nextIndex === -1 || nextIndex <= currentIndex) return null;

  return next;
};

export const canTransitionOrder = (from, to) =>
  resolveOrderTransition(from, to) !== null;

/** Human friendly status text used in timeline messages. */
export const ORDER_STATUS_LABELS = {
  PLACED: "Order placed",
  CONFIRMED: "Order confirmed",
  PROCESSING: "Processing",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** Statuses after which the order is physically on its way. */
export const SHIPMENT_STATUSES = ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];

/** The statuses an order may legitimately move to from its current one. */
export const allowedNextStatuses = (status) => {
  const current = normaliseStatus(status);
  if (!ORDER_STATUSES.includes(current) || TERMINAL_ORDER_STATUSES.includes(current)) {
    return [];
  }
  const index = ORDER_FLOW.indexOf(current);
  const forward = index >= 0 ? ORDER_FLOW.slice(index + 1) : [...ORDER_FLOW];
  return [...forward, "CANCELLED"];
};

const SHIPMENT_TEXT_MAX = 80;
const TRACKING_URL_MAX = 500;

const cleanShipmentText = (value, max = SHIPMENT_TEXT_MAX) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * Accepts only absolute http(s) URLs (or null/empty). This blocks
 * `javascript:`/`data:` links from ever reaching the customer's browser.
 */
export const normaliseTrackingUrl = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return { url: null };
  if (raw.length > TRACKING_URL_MAX) return { error: "Tracking URL is too long" };
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { error: "Tracking URL must be a valid link" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { error: "Tracking URL must start with http:// or https://" };
  }
  return { url: parsed.toString().slice(0, TRACKING_URL_MAX) };
};

const normaliseDeliveryDate = (value) => {
  if (value === null || value === undefined || value === "") return { date: null };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { error: "Estimated delivery must be a valid date" };
  }
  return { date };
};

/**
 * Validates and normalises the admin shipment form.
 *
 * @returns {{ data?: object, error?: string }}
 */
export const normaliseShipmentInput = (input = {}) => {
  const courierName = cleanShipmentText(input.courierName);
  const trackingNumber = cleanShipmentText(input.trackingNumber);
  const tracking = normaliseTrackingUrl(input.trackingUrl);
  if (tracking.error) return { error: tracking.error };

  const delivery = normaliseDeliveryDate(input.estimatedDelivery);
  if (delivery.error) return { error: delivery.error };

  // A tracking number without a courier (or vice versa) is almost always a
  // half-filled form; keep the data coherent.
  if (Boolean(courierName) !== Boolean(trackingNumber)) {
    return { error: "Courier name and tracking number must be provided together" };
  }

  return {
    data: {
      courierName: courierName || null,
      trackingNumber: trackingNumber || null,
      trackingUrl: tracking.url,
      estimatedDelivery: delivery.date,
    },
  };
};

const sameDate = (a, b) => {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return new Date(a).getTime() === new Date(b).getTime();
};

/** True when the normalised shipment matches what is already stored. */
export const shipmentUnchanged = (existing = {}, next = {}) =>
  (existing.courierName || null) === (next.courierName || null) &&
  (existing.trackingNumber || null) === (next.trackingNumber || null) &&
  (existing.trackingUrl || null) === (next.trackingUrl || null) &&
  sameDate(existing.estimatedDelivery, next.estimatedDelivery);

/** A meaningful timeline description for a status change. */
export const describeOrderEvent = (status, shipment = {}) => {
  const courier = cleanShipmentText(shipment.courierName);
  const tracking = cleanShipmentText(shipment.trackingNumber);
  switch (status) {
    case "CONFIRMED":
      return "Payment confirmed. We're preparing your order.";
    case "PROCESSING":
      return "Your order is being picked and processed.";
    case "PACKED":
      return "Your order has been packed and is ready to ship.";
    case "SHIPPED":
      if (courier && tracking) return `Shipped via ${courier} · ${tracking}.`;
      if (courier) return `Shipped via ${courier}.`;
      return "Your order has been shipped.";
    case "OUT_FOR_DELIVERY":
      return "Your parcel is out for delivery today.";
    case "DELIVERED":
      return "Delivered. We hope you love it.";
    case "CANCELLED":
      return "Order cancelled.";
    default:
      return ORDER_STATUS_LABELS[status] || "Status updated";
  }
};

/**
 * Timestamp fields to stamp when an order reaches a given status. Only sets a
 * field once, so replaying a transition never overwrites the real timestamp.
 */
export const shipmentTimestampPatch = (next, existing = {}, now = new Date()) => {
  const patch = {};
  if (SHIPMENT_STATUSES.includes(next) && !existing.shippedAt) {
    patch.shippedAt = now;
  }
  if (next === "DELIVERED" && !existing.deliveredAt) {
    patch.deliveredAt = now;
  }
  return patch;
};

/**
 * Generates a unique, human-readable order number.
 *
 * Format: SHP-YYYYMMDD-XXXXXX. Collisions are handled by the unique index and
 * a retry in `ensureOrderFromPayment`.
 */
export const generateOrderNumber = (now = Date.now()) => {
  const date = new Date(now);
  const stamp = Number.isNaN(date.getTime())
    ? "00000000"
    : date.toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SHP-${stamp}-${random}`;
};

const toNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const buildItems = (items) =>
  (Array.isArray(items) ? items : []).map((item) => ({
    productId: item?.id ? String(item.id) : null,
    name: String(item?.name ?? "Item"),
    image: item?.image ?? null,
    price: toNumber(item?.price),
    originalPrice: toNumber(item?.originalPrice),
    qty: Math.max(1, Math.trunc(toNumber(item?.qty, 1))),
    lineTotal: toNumber(item?.lineTotal, toNumber(item?.price) * toNumber(item?.qty, 1)),
  }));

/**
 * Copies the authoritative fields off a Payment row into order fields.
 * `payment.amount` is the server-computed total, never a client figure.
 */
const orderFieldsFromPayment = (payment, { paymentStatus } = {}) => ({
  checkoutId: String(payment.orderId),
  userId: payment.userId || null,
  email: payment.email || null,
  customerName: payment.name || null,
  phone: payment.phone || null,
  address: payment.address || null,
  city: payment.city || null,
  state: payment.state || null,
  zip: payment.zip || null,
  country: payment.country || null,
  subtotal: toNumber(payment.subtotal),
  discount: toNumber(payment.discount),
  shipping: toNumber(payment.shipping),
  total: toNumber(payment.amount),
  coupon: payment.coupon || null,
  paymentMethod: payment.method || null,
  paymentStatus: paymentStatus || payment.status || null,
  paymentProvider: payment.provider || null,
  razorpayPaymentId: payment.razorpayPaymentId || null,
});

/**
 * Creates the order for a settled payment, idempotently.
 *
 * Returns the existing order when one already exists for the checkout, so it
 * is safe to call from the checkout confirmation and from a webhook that
 * races it.
 *
 * @param {object} payment a Payment row (must include `orderId` and `items`)
 * @param {{ paymentStatus?: string, status?: string, attempts?: number }} options
 * @returns {Promise<object|null>} the Order row, or null when it cannot be built
 */
export const ensureOrderFromPayment = async (payment, options = {}) => {
  if (!payment?.orderId) return null;
  if (!ordersEnabled()) return null;

  const checkoutId = String(payment.orderId);
  const client = prisma.order;
  if (!client || typeof client.findUnique !== "function") return null;

  const existing = await client.findUnique({ where: { checkoutId } });
  if (existing) return existing;

  const items = buildItems(payment.items);
  if (!items.length) return null;

  const status = isOrderStatus(options.status) ? normaliseStatus(options.status) : "PLACED";
  const attempts = Math.max(1, Number(options.attempts) || 3);

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await client.create({
        data: {
          ...orderFieldsFromPayment(payment, options),
          orderNumber: generateOrderNumber(),
          status,
          items: { create: items },
          events: {
            create: {
              status,
              actor: "SYSTEM",
              message:
                status === "PLACED"
                  ? "Order placed"
                  : ORDER_STATUS_LABELS[status] || "Order created",
            },
          },
        },
        include: { items: true, events: true },
      });
    } catch (error) {
      if (error?.code === "P2002") {
        // Another request won the race for this checkout — return its order.
        const winner = await client.findUnique({ where: { checkoutId } });
        if (winner) return winner;
        // Otherwise it was an order-number collision: try a fresh number.
        continue;
      }
      throw error;
    }
  }

  return null;
};

/**
 * Finds the order for a checkout id, or null when order persistence is off
 * (the test environment) or none exists yet.
 */
export const findOrderByCheckoutId = async (checkoutId) => {
  if (!checkoutId || !ordersEnabled()) return null;
  const client = prisma.order;
  if (!client || typeof client.findUnique !== "function") return null;
  return client.findUnique({ where: { checkoutId: String(checkoutId) } });
};

/** Joins the stored delivery fields into the single line customers expect. */
export const formatOrderAddress = (order = {}) => {
  const locality = [order.state, order.zip].filter(Boolean).join(" ");
  const country = order.country
    ? COUNTRIES[String(order.country).toUpperCase()]?.name || order.country
    : null;
  return (
    [order.address, order.city, locality, country].filter(Boolean).join(", ") ||
    null
  );
};

/** Shapes an Order row (with items and events) for the API clients. */
export const serialiseOrder = (order = {}) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
  status: order.status,
  items: (order.items || []).map((item) => ({
    id: item.id,
    productId: item.productId ?? null,
    name: item.name,
    image: item.image ?? null,
    price: item.price,
    originalPrice: item.originalPrice ?? 0,
    qty: item.qty,
    lineTotal: item.lineTotal ?? item.price * item.qty,
  })),
  subtotal: order.subtotal ?? 0,
  discount: order.discount ?? 0,
  shipping: order.shipping ?? 0,
  total: order.total ?? 0,
  coupon: order.coupon ?? null,
  payment: order.paymentMethod ?? null,
  paymentStatus: order.paymentStatus ?? null,
  paymentProvider: order.paymentProvider ?? null,
  address: formatOrderAddress(order),
  customer: {
    name: order.customerName ?? null,
    phone: order.phone ?? null,
    email: order.email ?? null,
    country: order.country ?? null,
  },
  shipment: {
    courierName: order.courierName ?? null,
    trackingNumber: order.trackingNumber ?? null,
    trackingUrl: order.trackingUrl ?? null,
    estimatedDelivery: order.estimatedDelivery ?? null,
    shippedAt: order.shippedAt ?? null,
    deliveredAt: order.deliveredAt ?? null,
  },
  events: (order.events || [])
    .slice()
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((event) => ({
      id: event.id,
      status: event.status,
      message: event.message ?? null,
      // `description` is the same human text as `message`, exposed under the
      // name the tracking UI uses.
      description: event.message ?? null,
      actor: event.actor ?? "SYSTEM",
      createdAt: event.createdAt,
    })),
});
