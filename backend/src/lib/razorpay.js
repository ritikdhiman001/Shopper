/**
 * Razorpay integration helpers.
 *
 * Everything secret lives on the server. The browser only ever receives the
 * public *key id* — never the key secret and never the webhook secret.
 *
 * Environment variables are read lazily (on every call) rather than captured
 * at import time. That keeps the module usable in tests, where the
 * environment is set up after the module graph has been loaded.
 */
import crypto from "node:crypto";
import Razorpay from "razorpay";

/** Razorpay's `receipt` field accepts at most 40 characters. */
export const MAX_RECEIPT_LENGTH = 40;

/** Razorpay orders must be for at least 100 paise (₹1). */
export const MIN_AMOUNT_PAISE = 100;

const readEnv = (name) => String(process.env[name] || "").trim();

export const isRazorpayConfigured = () =>
  Boolean(readEnv("RAZORPAY_KEY_ID") && readEnv("RAZORPAY_KEY_SECRET"));

export const isWebhookConfigured = () =>
  Boolean(readEnv("RAZORPAY_WEBHOOK_SECRET"));

/** The public key id — safe to send to the browser. */
export const getPublicKeyId = () => readEnv("RAZORPAY_KEY_ID");

let client = null;
let clientOverride = null;

/**
 * Returns a Razorpay client, or null when the credentials are missing.
 * Callers must handle null rather than assuming it is configured.
 */
export const getRazorpayClient = () => {
  if (clientOverride) return clientOverride;
  if (!isRazorpayConfigured()) return null;
  if (!client) {
    client = new Razorpay({
      key_id: readEnv("RAZORPAY_KEY_ID"),
      key_secret: readEnv("RAZORPAY_KEY_SECRET"),
    });
  }
  return client;
};

/**
 * Test seam: replaces the live Razorpay client with a stub.
 *
 * Only used by the automated tests so they never touch the real Razorpay
 * API. Production code never calls this.
 */
export const __setRazorpayClient = (stub) => {
  clientOverride = stub;
};

/** Test seam: restores the real Razorpay client. */
export const __resetRazorpayClient = () => {
  clientOverride = null;
  client = null;
};

/**
 * Converts a rupee amount into the integer paise Razorpay expects.
 * Rounds to avoid floating point drift (999.005 -> 99901).
 */
export const toPaise = (rupees) => Math.round(Number(rupees) * 100);

/**
 * Compares two strings in constant time.
 *
 * `crypto.timingSafeEqual` throws when the buffers have different lengths,
 * so the length is checked first — the length of a signature is not secret.
 */
export const safeCompare = (a, b) => {
  const left = Buffer.from(String(a ?? ""), "utf8");
  const right = Buffer.from(String(b ?? ""), "utf8");
  if (left.length !== right.length || left.length === 0) return false;
  return crypto.timingSafeEqual(left, right);
};

const hmacSha256 = (payload, secret) =>
  crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");

/**
 * Verifies the signature Razorpay Checkout returns after a successful
 * payment.
 *
 * The signed payload is `razorpay_order_id|razorpay_payment_id` and the key
 * is the API key secret.
 */
export const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  if (!orderId || !paymentId || !signature) return false;
  const secret = readEnv("RAZORPAY_KEY_SECRET");
  if (!secret) return false;

  const expected = hmacSha256(`${orderId}|${paymentId}`, secret);
  return safeCompare(expected, signature);
};

/**
 * Verifies the `x-razorpay-signature` header of a webhook delivery.
 *
 * The signed payload is the RAW request body — re-serialising the parsed
 * JSON would change the bytes and break the signature.
 */
export const verifyWebhookSignature = (rawBody, signature) => {
  if (!rawBody || !signature) return false;
  const secret = readEnv("RAZORPAY_WEBHOOK_SECRET");
  if (!secret) return false;

  const body = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody), "utf8");

  const expected = hmacSha256(body, secret);
  return safeCompare(expected, signature);
};

/**
 * Normalises a receipt to something Razorpay accepts: a non-empty string of
 * at most 40 characters.
 */
export const normaliseReceipt = (value) =>
  String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, MAX_RECEIPT_LENGTH);

/**
 * A stable digest of a raw body. Used as a fallback event id when Razorpay
 * does not send `x-razorpay-event-id`, so a redelivery is still deduplicated.
 */
export const digestBody = (rawBody) => {
  const body = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody ?? ""), "utf8");
  return `sha256:${crypto.createHash("sha256").update(body).digest("hex")}`;
};
