/**
 * Payment status vocabulary and the rules for moving between statuses.
 *
 * Statuses only ever move forward. A payment that is already PAID is never
 * downgraded, so a late or duplicated webhook cannot undo a settled payment.
 */

export const PAYMENT_STATUS = {
  /** A Razorpay order was created; the shopper has not paid yet. */
  CREATED: "CREATED",
  /** Money is expected but not yet settled (COD, authorized, awaiting capture). */
  PENDING: "PENDING",
  /** Verified and captured by the provider. */
  PAID: "PAID",
  /** The provider reported a failure. */
  FAILED: "FAILED",
};

/**
 * The status of a single Razorpay checkout attempt.
 *
 * An attempt is one trip through Razorpay Checkout for a basket. The order
 * may have several attempts (a shopper who dismisses Checkout and tries
 * again gets a new one).
 */
export const ATTEMPT_STATUS = {
  /** The provider order exists but the shopper has not paid yet. */
  CREATED: "CREATED",
  /** The provider authorised the payment; capture has not happened yet. */
  AUTHORIZED: "AUTHORIZED",
  /** The provider captured the payment. */
  CAPTURED: "CAPTURED",
  /** The provider reported a failure for this attempt. */
  FAILED: "FAILED",
};

/**
 * Which attempt statuses may follow which. Anything not listed here is
 * refused, so an attempt never moves backwards.
 */
const ALLOWED_ATTEMPT_TRANSITIONS = {
  CREATED: ["AUTHORIZED", "CAPTURED", "FAILED"],
  AUTHORIZED: ["CAPTURED", "FAILED"],
  FAILED: [],
  CAPTURED: [],
};

/**
 * Picks the attempt status to move to, or null when the change must not
 * happen.
 *
 * @param {string} current
 * @param {string} next
 * @returns {string | null}
 */
export const resolveAttemptTransition = (current, next) => {
  if (!next) return null;
  if (current === next) return null;
  const allowed = ALLOWED_ATTEMPT_TRANSITIONS[current];
  if (!allowed) return null;
  return allowed.includes(next) ? next : null;
};

/**
 * Which statuses may follow which. Anything not listed here is refused.
 */
const ALLOWED_TRANSITIONS = {
  CREATED: ["PENDING", "PAID", "FAILED"],
  PENDING: ["PAID", "FAILED"],
  // A failed payment may start a new attempt, which starts it over.
  FAILED: ["CREATED", "PAID"],
  PAID: [],
};

/**
 * Decides whether a status change is permitted.
 *
 * @param {string} current
 * @param {string} next
 * @returns {boolean}
 */
export const canTransition = (current, next) => {
  if (!next) return false;
  if (current === next) return true;
  const allowed = ALLOWED_TRANSITIONS[current];
  if (!allowed) return false;
  return allowed.includes(next);
};

/**
 * Picks the status to move to, or null when the change must not happen.
 *
 * @param {string} current the status currently stored
 * @param {string} next the status the provider is reporting
 * @returns {string | null} the status to write, or null to leave it alone
 */
export const resolveTransition = (current, next) => {
  if (!next) return null;
  if (current === next) return null;
  if (!canTransition(current, next)) return null;
  return next;
};
