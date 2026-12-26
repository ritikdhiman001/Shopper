import crypto from "node:crypto";
import { siteUrl } from "./config.js";

/**
 * Signed links and opaque tokens used by the email flows.
 *
 * Unsubscribe links are HMAC signed so they can be clicked from an email
 * without a session, yet cannot be forged for another customer. Password reset
 * tokens are random and only their hash is stored.
 */

const signingSecret = () =>
  process.env.EMAIL_UNSUBSCRIBE_SECRET ||
  process.env.USERSECRETKEY ||
  "shopper-email-development-secret";

const base64url = (buffer) => buffer.toString("base64url");

const sign = (payload) =>
  crypto.createHmac("sha256", signingSecret()).update(payload).digest();

/** Creates a link token that identifies a customer for preference changes. */
export const createUnsubscribeToken = (userId) => {
  if (!userId) return "";
  const id = base64url(Buffer.from(String(userId), "utf8"));
  const signature = base64url(sign(id));
  return `${id}.${signature}`;
};

/** Verifies a preference token, returning the user id or null. */
export const verifyUnsubscribeToken = (token) => {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [id, signature] = token.split(".");
  if (!id || !signature) return null;

  const expected = sign(id);
  let provided;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (provided.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(provided, expected)) return null;

  try {
    const userId = Buffer.from(id, "base64url").toString("utf8");
    return userId || null;
  } catch {
    return null;
  }
};

/** Appended to every transactional footer. */
export const preferencesUrl = (userId) =>
  userId
    ? siteUrl(`/email-preferences?token=${encodeURIComponent(createUnsubscribeToken(userId))}`)
    : siteUrl("/email-preferences");

export const unsubscribeUrl = (userId) =>
  userId
    ? siteUrl(`/unsubscribe?token=${encodeURIComponent(createUnsubscribeToken(userId))}`)
    : siteUrl("/unsubscribe");

/** Password reset tokens are random and stored only as a SHA-256 hash. */
export const generateResetToken = () => {
  const raw = crypto.randomBytes(32).toString("base64url");
  return { raw, hash: hashResetToken(raw) };
};

export const hashResetToken = (raw) =>
  crypto
    .createHash("sha256")
    .update(`${String(raw)}:${signingSecret()}`)
    .digest("hex");

export const resetPasswordUrl = (rawToken) =>
  siteUrl(`/reset-password?token=${encodeURIComponent(String(rawToken))}`);
