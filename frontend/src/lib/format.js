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
  PLACED: { label: "Order placed", tone: "bg-amber-50 text-amber-700" },
  PACKED: { label: "Packed", tone: "bg-sky-50 text-sky-700" },
  SHIPPED: { label: "Shipped", tone: "bg-indigo-50 text-indigo-700" },
  DELIVERED: { label: "Delivered", tone: "bg-emerald-50 text-emerald-700" },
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

