/**
 * Razorpay Checkout helpers for the browser.
 *
 * Only the PUBLIC key id is ever used here. The key secret and the webhook
 * secret live on the server and are never sent to the browser.
 */

/** Razorpay's Checkout script. It is loaded lazily so it is never bundled. */
const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

/** The public key id, safe to expose to the browser. */
export const RAZORPAY_KEY_ID =
  import.meta.env.VITE_RAZORPAY_KEY || import.meta.env.VITE_RAZORPAY_KEY_ID || "";

let scriptPromise = null;

/**
 * Injects the Razorpay Checkout script once and waits for it to be ready.
 *
 * The promise is cached so several checkout attempts reuse the same script
 * tag instead of loading it again.
 */
export const loadRazorpay = () => {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Checkout is not available here."));
  }

  if (window.Razorpay) return Promise.resolve(window.Razorpay);

  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        reject(new Error("Razorpay Checkout could not be loaded."));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Razorpay Checkout could not be loaded."));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
};

/**
 * Builds a client generated attempt key.
 *
 * The server treats it as the idempotency key for one checkout attempt, so
 * a retry of the same request reuses the same provider order while a fresh
 * attempt (after the shopper dismissed Checkout) gets a new one.
 */
export const buildAttemptKey = () => {
  const random =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `att_${random}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
};

/**
 * Opens Razorpay Checkout and resolves when the shopper pays.
 *
 * The `handler` is used instead of `callback_url` so the payment is
 * confirmed by our own backend call rather than by a redirect.
 *
 * @param {object} options
 * @param {string} options.keyId public Razorpay key id
 * @param {string} options.razorpayOrderId provider order id
 * @param {number} options.amount amount in paise
 * @param {string} [options.name] shop name shown in the Checkout header
 * @param {string} [options.description]
 * @param {object} [options.prefill]
 * @param {(payment: object) => Promise<void>} options.handler called with the
 *   Checkout response when the shopper completes a payment
 * @returns {Promise<object>} resolves with the Checkout response
 */
export const openRazorpayCheckout = ({
  keyId,
  razorpayOrderId,
  amount,
  name = "Shopper",
  description = "Order payment",
  prefill = {},
  handler,
}) =>
  new Promise((resolve, reject) => {
    if (!keyId) {
      reject(new Error("Online payment is not available right now."));
      return;
    }

    // The reason a payment failed is remembered so the shopper gets a
    // meaningful message when the modal closes.
    let failureReason = null;

    const options = {
      key: keyId,
      order_id: razorpayOrderId,
      amount: { amount: Number(amount), currency: "INR" },
      name,
      description,
      prefill,
      notes: { orderId: razorpayOrderId },
      theme: { color: "#111111" },
      // Razorpay will not reuse a closed order id, so an in-modal retry is
      // switched off. A retry starts a fresh attempt with a new provider
      // order instead.
      retry: { enabled: false },
      // The handler decides whether the order is confirmed, so Checkout must
      // not close itself before the server has verified the payment.
      handler: async (response) => {
        try {
          await handler(response);
          resolve(response);
        } catch (error) {
          // Reject first: the promise settles once, so the real reason wins
          // over the generic "cancelled" message the dismiss handler uses.
          reject(error);
          // The server refused the payment, so the sheet must not stay open
          // showing a completed payment.
          try {
            checkout.close();
          } catch {
            /* the sheet may already be gone */
          }
        }
      },
      modal: {
        ondismiss: () =>
          reject(
            new Error(
              failureReason ||
                "The payment was cancelled. Your bag is intact.",
            ),
          ),
      },
    };

    const checkout = new window.Razorpay(options);

    checkout.on("payment.failed", (response) => {
      failureReason =
        response?.error?.description ||
        response?.error?.code ||
        "The payment could not be completed.";
      // Close the modal so the shopper sees the message instead of sitting
      // in front of a sheet that will not go away.
      checkout.close();
    });

    checkout.open();
  });
