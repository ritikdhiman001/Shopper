/**
 * Configuration for the transactional email system.
 *
 * Everything here is derived from the environment so secrets never touch the
 * repository. The helpers are deliberately small and pure so they are easy to
 * test without a database or network.
 */

const trimTrailingSlash = (value) => String(value || "").replace(/\/+$/, "");

/** The storefront origin used in email links. */
export const getSiteUrl = () => {
  const explicit = trimTrailingSlash(process.env.FRONTEND_URL);
  if (explicit) return explicit;

  const fromOrigins = (
    process.env.CLIENT_ORIGINS ||
    process.env.SHOP_URL ||
    ""
  )
    .split(",")
    .map((origin) => trimTrailingSlash(origin.trim()))
    .filter(Boolean)[0];

  return fromOrigins || "http://localhost:4000";
};

/** Absolute URL for a path on the storefront. */
export const siteUrl = (path = "/") =>
  `${getSiteUrl()}/${String(path).replace(/^\/+/, "")}`;

/** The From header. Resend requires a verified domain in production. */
export const getEmailFrom = () =>
  process.env.EMAIL_FROM || "Shopper <no-reply@shopper.local>";

export const getReplyTo = () => process.env.EMAIL_REPLY_TO || null;

/** Master switch, e.g. to pause all outbound mail during an incident. */
export const emailEnabled = () => process.env.EMAIL_ENABLED !== "false";

/**
 * Writing to the outbox is a side effect of business actions. In tests it is
 * skipped unless explicitly forced, so mocked controller tests never touch a
 * real database.
 */
export const emailsEnabled = () =>
  emailEnabled() &&
  (process.env.NODE_ENV !== "test" || process.env.EMAIL_FORCE === "1");

/** The background worker must never run inside the test suite. */
export const workerEnabled = () =>
  emailEnabled() &&
  process.env.NODE_ENV !== "test" &&
  process.env.EMAIL_WORKER_ENABLED !== "false";

export const getMaxAttempts = () => {
  const value = Number(process.env.EMAIL_MAX_ATTEMPTS);
  return Number.isInteger(value) && value > 0 ? Math.min(value, 20) : 5;
};

/** Exponential backoff between retries, capped so a row cannot stall forever. */
export const getRetryDelayMs = (attempt = 1) => {
  const base = Number(process.env.EMAIL_RETRY_BASE_MS) || 60_000;
  const cap = Number(process.env.EMAIL_RETRY_MAX_MS) || 6 * 60 * 60_000;
  return Math.min(base * 2 ** Math.max(0, attempt - 1), cap);
};

export const getWorkerIntervalMs = () => {
  const value = Number(process.env.EMAIL_WORKER_INTERVAL_MS);
  return Number.isInteger(value) && value >= 1_000 ? value : 15_000;
};

export const getBatchSize = () => {
  const value = Number(process.env.EMAIL_WORKER_BATCH);
  return Number.isInteger(value) && value > 0 ? Math.min(value, 100) : 20;
};

export const isResendConfigured = () => Boolean(process.env.RESEND_API_KEY);

/** Fallback admin recipients, used until an admin saves settings in the UI. */
export const getAdminFallbackRecipients = () =>
  String(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => /^\S+@\S+\.\S+$/.test(email));

/** Default toggles for admin-facing email alerts. */
export const DEFAULT_ADMIN_EMAIL_SETTINGS = {
  recipients: [],
  notifyNewOrder: true,
  notifyFailedPayment: true,
  notifyNewCustomer: true,
  notifyNewReview: true,
};

export const ADMIN_EMAIL_SETTING_KEY = "email.admin";
