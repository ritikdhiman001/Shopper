import prisma from "../../PrismaClient.js";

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
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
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
  return [order.address, order.city, locality].filter(Boolean).join(", ") || null;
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
  },
  events: (order.events || [])
    .slice()
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((event) => ({
      id: event.id,
      status: event.status,
      message: event.message ?? null,
      actor: event.actor ?? "SYSTEM",
      createdAt: event.createdAt,
    })),
});
