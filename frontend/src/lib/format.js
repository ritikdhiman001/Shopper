export const currency = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

/** Maximum units a single product can be added to the bag in. */
export const MAX_QUANTITY = 10;

/** Free shipping threshold in ₹. */
export const FREE_SHIPPING_THRESHOLD = 999;

/** Flat shipping fee applied below the free shipping threshold (₹). */
export const SHIPPING_FEE = 79;

export const discountPercent = (price, discountPrice) => {
  const p = Number(price);
  const d = Number(discountPrice);
  if (!p || p <= d) return 0;
  return Math.round(((p - d) / p) * 100);
};

export const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

export const CATEGORY_LABELS = {
  MEN: "Men",
  WOMEN: "Women",
  KIDS: "Kids",
};

export const CATEGORY_ROUTES = {
  mens: "MEN",
  womens: "WOMEN",
  kids: "KIDS",
};

export const CATEGORY_SLUGS = {
  MEN: "mens",
  WOMEN: "womens",
  KIDS: "kids",
};

/** Normalises any category casing coming from the API to the backend enum. */
export const normalizeCategory = (value) =>
  String(value || "")
    .toUpperCase()
    .trim();

/** Maps a backend category enum to its storefront route slug. */
export const categorySlug = (value) => CATEGORY_SLUGS[normalizeCategory(value)];

export const ORDER_STATUS = {
  PLACED: {
    label: "Order placed",
    tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  CONFIRMED: {
    label: "Confirmed",
    tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  },
  PROCESSING: {
    label: "Processing",
    tone: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  PACKED: {
    label: "Packed",
    tone: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  },
  SHIPPED: {
    label: "Shipped",
    tone: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for delivery",
    tone: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  },
  DELIVERED: {
    label: "Delivered",
    tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "bg-red-500/10 text-red-600 dark:text-red-400",
  },
};

/** The display metadata for an order status, falling back to "placed". */
export const statusMeta = (status) => ORDER_STATUS[status] || ORDER_STATUS.PLACED;

/** The happy-path stages, in order, used for the tracking timeline. */
export const ORDER_TIMELINE = [
  "PLACED",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

/** Current position on the timeline (-1 for cancelled orders). */
export const orderStage = (status) => {
  if (status === "CANCELLED") return -1;
  return ORDER_TIMELINE.indexOf(status);
};

export const PAYMENT_METHODS = {
  upi: "UPI",
  card: "Card",
  cod: "Cash on delivery",
};

export const paymentMethodLabel = (value) =>
  PAYMENT_METHODS[String(value || "").toLowerCase()] || value || "—";

/**
 * Builds a unique, collision-resistant order id. It is shared between the
 * local order record and the server payment record so the two can be
 * reconciled, and it is idempotent on the server so a retry cannot create a
 * duplicate payment.
 */
export const buildOrderId = () => {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `ORD-${Date.now().toString(36).toUpperCase()}-${random}`;
};

