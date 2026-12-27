import prisma from "../../../PrismaClient.js";
import {
  FREE_SHIPPING_THRESHOLD,
  SHIPPING_FEE,
  listActiveCoupons,
} from "../pricing.js";
import { ORDER_STATUS_LABELS } from "../orders.js";

/**
 * Server-built "live site data" for the shopping assistant.
 *
 * The model never touches the database and never receives a client-supplied
 * order number, email or id. This module decides — from the question and the
 * authenticated user only — which fresh, authoritative records to include:
 *
 *   - products from the catalogue (name, price, category, link)
 *   - the coupons the server honours
 *   - the current shipping rules
 *   - the signed-in customer's own recent orders and shipment state
 *
 * Data sources are injectable so retrieval can be tested without a database.
 */

const ORDER_INTENT =
  /\b(track|tracking|shipment|parcel|courier|dispatch|dispatched|delivered|delivery status|my order|order status|order number|out for delivery)\b/;
const COUPON_INTENT = /\b(coupon|coupons|promo|promos|promocode|voucher|vouchers|discount|discounts)\b/;
const SHIPPING_INTENT =
  /\b(shipping|ship|delivery|deliver|dispatch|how long|shipping fee|shipping cost|free shipping)\b/;
const PRODUCT_INTENT =
  /\b(product|products|catalog|catalogue|clothes|clothing|apparel|fashion|dress|dresses|shirt|shirts|jeans|top|tops|shoe|shoes|t-shirt|tshirt|jacket|kurti|saree|buy|shop|looking for|price of)\b/;

const CATEGORY_WORDS = {
  men: "MEN",
  mens: "MEN",
  "men's": "MEN",
  women: "WOMEN",
  womens: "WOMEN",
  "women's": "WOMEN",
  kids: "KIDS",
  kid: "KIDS",
  children: "KIDS",
};

const STOP = new Set([
  "the", "a", "an", "some", "any", "please", "show", "me", "find", "looking",
  "for", "buy", "want", "need", "have", "has", "do", "does", "you", "your",
  "i", "my", "we", "our", "is", "are", "was", "were", "be", "can", "could",
  "would", "should", "will", "to", "of", "in", "on", "at", "and", "or", "with",
  "about", "what", "whats", "which", "how", "much", "many", "there", "that",
  "this", "under", "below", "less", "than", "up", "upto", "within", "max",
  "maximum", "rs", "rupees", "inr", "price", "cost", "cheapest", "cheap",
  "best", "good", "nice", "new", "latest", "product", "products", "item",
  "items", "catalog", "catalogue", "clothes", "clothing", "apparel", "fashion",
  "available", "stock", "size", "sizes", "colour", "color", "colours", "colors",
]);

const toText = (value) => String(value ?? "").trim();

export const detectCategory = (message) => {
  for (const raw of toText(message).toLowerCase().split(/[^a-z']+/)) {
    if (CATEGORY_WORDS[raw]) return CATEGORY_WORDS[raw];
  }
  return null;
};

/** Extracts a price ceiling such as "under 1000", "below ₹1,500" or "₹800". */
export const detectMaxPrice = (message) => {
  const text = toText(message);
  const under =
    /(?:under|below|less than|up to|upto|within|max|maximum)\s*(?:₹|rs\.?|inr)?\s*([\d][\d,]*)/i.exec(
      text,
    );
  const anyPrice = /(?:₹|rs\.?|inr)\s*([\d][\d,]*)/i.exec(text);
  const match = under || anyPrice;
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : null;
};

/** Turns a shopping question into product keywords, dropping filler words. */
export const extractKeywords = (message) => {
  const seen = new Set();
  const words = toText(message)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .split(/\s+/);
  for (const word of words) {
    const token = word.replace(/^'+|'+$/g, "");
    if (token.length < 3) continue;
    if (STOP.has(token) || CATEGORY_WORDS[token]) continue;
    if (/^\d+$/.test(token)) continue;
    seen.add(token);
  }
  return [...seen];
};

const formatMoney = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? `₹${Math.round(number)}` : "";
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
};

const formatProducts = (products) =>
  `PRODUCTS (live catalogue results):\n${products
    .map(
      (product) =>
        `- ${product.name} — ${formatMoney(product.discountPrice)}${
          product.price && product.price > product.discountPrice
            ? ` (was ${formatMoney(product.price)})`
            : ""
        } · ${product.category} · /product/${product.id}`,
    )
    .join("\n")}`;

const formatOrders = (orders) =>
  `CUSTOMER ORDERS (this signed-in customer only):\n${orders
    .map((order) => {
      const parts = [
        `${order.orderNumber}: ${ORDER_STATUS_LABELS[order.status] || order.status}`,
      ];
      const courier = [order.courierName, order.trackingNumber]
        .filter(Boolean)
        .join(" · ");
      if (courier) parts.push(courier);
      if (order.trackingUrl) parts.push("tracking link available");
      const eta = formatDate(order.estimatedDelivery);
      if (eta) parts.push(`estimated delivery ${eta}`);
      if (order.total != null) parts.push(`total ${formatMoney(order.total)}`);
      return `- ${parts.join(" · ")}`;
    })
    .join("\n")}`;

const formatCoupons = (coupons) =>
  `ACTIVE COUPONS (server-authoritative):\n${coupons
    .map((coupon) => `- ${coupon.code}: ${coupon.description}`)
    .join("\n")}`;

const shippingInfo = () => ({
  threshold: FREE_SHIPPING_THRESHOLD,
  fee: SHIPPING_FEE,
  text: `Free shipping when the discounted subtotal is ₹${FREE_SHIPPING_THRESHOLD} or more; otherwise a flat ₹${SHIPPING_FEE} shipping fee applies. The FREESHIP coupon waives the shipping fee.`,
});

/** Catalogue lookup for the assistant. Reads the public product table only. */
export const searchProductsForAssistant = async ({
  keywords = [],
  category = null,
  maxPrice = null,
  limit = 5,
} = {}) => {
  const terms = new Set();
  for (const keyword of keywords) {
    const token = String(keyword).toLowerCase();
    if (token.length < 3) continue;
    terms.add(token);
    if (token.endsWith("es") && token.length > 4) terms.add(token.slice(0, -2));
    else if (token.endsWith("s") && token.length > 3) terms.add(token.slice(0, -1));
  }

  const or = [];
  for (const term of terms) {
    or.push({ name: { contains: term, mode: "insensitive" } });
    or.push({ description: { contains: term, mode: "insensitive" } });
  }

  const where = {};
  if (category) where.category = category;
  if (maxPrice != null) where.discountPrice = { lte: maxPrice };
  if (or.length) where.OR = or;

  // Never dump the whole catalogue: require at least one narrowing signal.
  if (!or.length && !category && maxPrice == null) return [];

  const rows = await prisma.clothes.findMany({
    where,
    orderBy: { discountPrice: "asc" },
    take: Math.max(1, Math.min(10, limit)),
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    price: row.price,
    discountPrice: row.discountPrice,
    category: row.category,
  }));
};

/** Recent orders for one user id (taken from the verified JWT, never the message). */
export const listUserOrdersForAssistant = async (userId, take = 3) => {
  if (!userId) return [];
  return prisma.order.findMany({
    where: { userId: String(userId) },
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(5, take)),
    select: {
      orderNumber: true,
      status: true,
      total: true,
      courierName: true,
      trackingNumber: true,
      trackingUrl: true,
      estimatedDelivery: true,
    },
  });
};

export const defaultLiveDeps = {
  searchProducts: searchProductsForAssistant,
  listUserOrders: listUserOrdersForAssistant,
  listCoupons: () => listActiveCoupons(),
  shippingInfo,
};

const EMPTY = () => ({
  text: "",
  hasData: false,
  notes: [],
  data: { products: [], orders: [], coupons: [], shipping: null },
});

/**
 * Builds the live-data block for a question.
 *
 * @param {{
 *   message: string,
 *   user?: { id?: string, role?: string } | null,
 *   deps?: typeof defaultLiveDeps
 * }} params
 */
export const buildLiveContext = async ({
  message,
  user = null,
  deps = defaultLiveDeps,
} = {}) => {
  const text = toText(message);
  if (!text) return EMPTY();

  const lower = text.toLowerCase();
  const category = detectCategory(text);
  const maxPrice = detectMaxPrice(text);
  // Shopper does not ship internationally, so never surface domestic shipping
  // rules for an international question — let the knowledge guard refuse it.
  const offScopeShipping = /\b(international|abroad|overseas|other countr)/.test(lower);
  const wantsProducts = PRODUCT_INTENT.test(lower) || Boolean(category) || maxPrice != null;
  const wantsOrders = ORDER_INTENT.test(lower);

  // A coupon is "in scope" when the question uses coupon wording or names a
  // real coupon code from the server table.
  let couponList = [];
  try {
    couponList = deps.listCoupons();
  } catch {
    couponList = [];
  }
  const namesCoupon = couponList.some((coupon) =>
    lower.includes(String(coupon.code).toLowerCase()),
  );
  const wantsCoupons = COUPON_INTENT.test(lower) || namesCoupon;
  const wantsShipping = SHIPPING_INTENT.test(lower) && !offScopeShipping;

  if (!wantsProducts && !wantsOrders && !wantsCoupons && !wantsShipping) {
    return EMPTY();
  }

  const result = EMPTY();
  const blocks = [];
  const notes = [];

  if (wantsProducts) {
    try {
      const products = await deps.searchProducts({
        keywords: extractKeywords(text),
        category,
        maxPrice,
        limit: 5,
      });
      result.data.products = products;
      if (products.length) {
        blocks.push(formatProducts(products));
      } else {
        notes.push(
          "No products matched this search in the live catalogue. Do not suggest specific products that were not returned.",
        );
      }
    } catch {
      notes.push("The live product catalogue is temporarily unavailable.");
    }
  }

  if (wantsOrders) {
    if (user && user.id) {
      try {
        const orders = await deps.listUserOrders(user.id, 3);
        result.data.orders = orders;
        if (orders.length) {
          blocks.push(formatOrders(orders));
        } else {
          notes.push("The signed-in customer has no orders yet.");
        }
      } catch {
        notes.push("The customer's orders could not be loaded right now.");
      }
    } else {
      notes.push(
        "The customer is not signed in. Do not look up, ask for or accept order numbers, emails or phone numbers in chat. Tell them to sign in or use the Track Order page to see their order status.",
      );
    }
  }

  if (wantsCoupons) {
    try {
      const coupons = couponList;
      result.data.coupons = coupons;
      if (coupons.length) blocks.push(formatCoupons(coupons));
    } catch {
      notes.push("The current coupon list could not be loaded.");
    }
  }

  if (wantsShipping) {
    try {
      const shipping = deps.shippingInfo();
      result.data.shipping = shipping;
      blocks.push(`SHIPPING: ${shipping.text}`);
    } catch {
      notes.push("The current shipping rules could not be loaded.");
    }
  }

  const parts = [...blocks];
  if (notes.length) {
    parts.push(`NOTES FOR THE ASSISTANT:\n- ${notes.join("\n- ")}`);
  }

  // A recognised shopping intent always reaches the model — even a "no
  // products matched" or "not signed in" note is a grounded answer. Unknown
  // topics produce no context and fall through to the "I don't know" path.
  return {
    text: parts.join("\n\n"),
    hasData: true,
    notes,
    data: result.data,
  };
};
