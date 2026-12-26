/**
 * Server-side pricing rules.
 *
 * These values are the authoritative source of truth for what a customer is
 * charged. The storefront keeps a mirrored copy in `frontend/src/lib/format.js`
 * for display purposes only — anything that affects money is recomputed here
 * from database prices. Client supplied totals are never trusted.
 */

/** Maximum units of a single product allowed in one order. */
export const MAX_QUANTITY = 10;

/** Maximum number of distinct line items allowed in one order. */
export const MAX_LINE_ITEMS = 50;

/** Free shipping threshold in ₹. */
export const FREE_SHIPPING_THRESHOLD = 999;

/** Flat shipping fee applied below the free shipping threshold (₹). */
export const SHIPPING_FEE = 79;

/** Coupons the server is willing to honour. */
export const COUPONS = {
  SHOPPER10: {
    type: "percent",
    value: 10,
    label: "10% off",
    description: "10% off the order subtotal.",
  },
  FLAT200: {
    type: "flat",
    value: 200,
    label: "₹200 off",
    description: "₹200 off, capped at the subtotal.",
  },
  FREESHIP: {
    type: "shipping",
    value: 0,
    label: "Free shipping",
    description: "Free shipping regardless of order value.",
  },
};

/**
 * Public view of the coupons the server actually honours. Used by the AI
 * assistant so it quotes the real, current codes rather than inventing them.
 */
export const listActiveCoupons = () =>
  Object.entries(COUPONS).map(([code, rule]) => ({
    code,
    type: rule.type,
    value: rule.value,
    label: rule.label,
    description: rule.description || rule.label,
  }));

/**
 * Computes the money breakdown for an order from authoritative product
 * records. `products` must be the rows fetched from the database — never
 * anything supplied by the client.
 *
 * @param {{ id: string, name: string, price: number, discountPrice: number }[]} products
 * @param {{ id: string, qty: number }[]} requestedItems
 * @param {string | null | undefined} coupon
 */
export const calculateOrder = (products, requestedItems, coupon) => {
  const items = requestedItems
    .map((item) => {
      const id = String(item.id);
      const product = products.find((p) => String(p.id) === id);
      // Unknown products are skipped — callers must validate ids first.
      if (!product) return null;

      const qty = Math.max(
        1,
        Math.min(MAX_QUANTITY, Number(item.qty) || 1),
      );
      const unitPrice = Number(product.discountPrice) || 0;

      return {
        id: String(product.id),
        name: product.name,
        image: product.image,
        price: unitPrice,
        originalPrice: Number(product.price) || 0,
        qty,
        lineTotal: Math.round(unitPrice * qty * 100) / 100,
      };
    })
    .filter(Boolean);

  const subtotal = Math.round(
    items.reduce((sum, item) => sum + item.lineTotal, 0) * 100,
  ) / 100;

  // Coupon is only honoured when it exists in the server-side table.
  const couponCode = String(coupon || "")
    .trim()
    .toUpperCase();
  const rule = COUPONS[couponCode] || null;

  let discount = 0;
  if (rule?.type === "percent") {
    discount = Math.round((subtotal * rule.value) / 100);
  } else if (rule?.type === "flat") {
    discount = Math.min(rule.value, subtotal);
  }

  const discountedSubtotal = Math.max(0, subtotal - discount);

  let shipping = 0;
  if (items.length) {
    if (discountedSubtotal < FREE_SHIPPING_THRESHOLD && rule?.type !== "shipping") {
      shipping = SHIPPING_FEE;
    }
  }

  const total = Math.round((discountedSubtotal + shipping) * 100) / 100;

  return {
    items,
    subtotal,
    discount,
    shipping,
    total,
    coupon: rule ? couponCode : null,
  };
};
