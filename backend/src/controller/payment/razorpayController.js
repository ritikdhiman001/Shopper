import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import {
  calculateOrder,
  MAX_LINE_ITEMS,
  MAX_QUANTITY,
} from "../../lib/pricing.js";
import {
  ATTEMPT_STATUS,
  PAYMENT_STATUS,
  resolveAttemptTransition,
  resolveTransition,
} from "../../lib/paymentStatus.js";
import { notify } from "../../lib/notifications.js";
import {
  queueAdminNewOrder,
  queueAdminPaymentFailed,
  queueOrderConfirmation,
  queuePaymentFailed,
  queuePaymentSuccess,
} from "../../lib/email/events.js";
import {
  ensureOrderFromPayment,
  findOrderByCheckoutId,
} from "../../lib/orders.js";
import {
  digestBody,
  getPublicKeyId,
  getRazorpayClient,
  isRazorpayConfigured,
  isWebhookConfigured,
  MIN_AMOUNT_PAISE,
  normaliseReceipt,
  toPaise,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../../lib/razorpay.js";

/** The online channels Razorpay Checkout can present. */
export const ONLINE_METHODS = ["upi", "card"];

/** Razorpay webhook events this app acts on. */
const HANDLED_EVENTS = new Set([
  "payment.captured",
  "payment.failed",
  "order.paid",
]);

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

/** Client generated attempt keys are opaque ids, not free text. */
const ATTEMPT_KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/** Delivery fields are optional but sanitised before they are stored. */
const cleanDelivery = (delivery = {}) => {
  const take = (value, max = 200) =>
    value ? String(value).trim().slice(0, max) : null;

  return {
    name: take(delivery.name, 120),
    phone: take(delivery.phone, 20),
    address: take(delivery.address),
    city: take(delivery.city, 120),
    state: take(delivery.state, 120),
    zip: take(delivery.zip, 12),
  };
};

/**
 * Validates the shape of an online payment request.
 *
 * Deliberately ignores any amount the client may have sent — the amount is
 * always recomputed from database prices.
 */
export const validateOnlinePayment = ({
  orderId,
  method,
  items,
  email,
  attemptKey,
}) => {
  if (!orderId || !String(orderId).trim()) {
    return { message: "Order id is required" };
  }
  if (String(orderId).trim().length > 64) {
    return { message: "Order id is too long" };
  }
  if (!ATTEMPT_KEY_PATTERN.test(String(attemptKey || ""))) {
    return { message: "A valid payment attempt key is required" };
  }
  if (!ONLINE_METHODS.includes(String(method || "").toLowerCase())) {
    return { message: "Unsupported payment method" };
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { message: "Order must contain at least one item" };
  }
  if (items.length > MAX_LINE_ITEMS) {
    return { message: `An order can contain at most ${MAX_LINE_ITEMS} items` };
  }
  for (const item of items) {
    if (!item || !item.id) {
      return { message: "Every item must reference a product" };
    }
    const qty = Number(item.qty);
    if (!Number.isFinite(qty) || qty < 1) {
      return { message: "Item quantity must be at least 1" };
    }
    if (qty > MAX_QUANTITY) {
      return { message: `Item quantity cannot exceed ${MAX_QUANTITY}` };
    }
  }
  if (email && !EMAIL_PATTERN.test(String(email).trim())) {
    return { message: "Enter a valid email address" };
  }
  return null;
};

/**
 * Loads the authoritative products for the requested lines and recomputes the
 * order total. Returns null when a product does not exist.
 */
const priceOrder = async (items, coupon) => {
  const requestedIds = [...new Set(items.map((item) => String(item.id)))];
  const products = await prisma.clothes.findMany({
    where: { id: { in: requestedIds } },
  });

  const found = new Set(products.map((p) => p.id));
  const missing = requestedIds.filter((id) => !found.has(id));
  if (missing.length) return null;

  const order = calculateOrder(products, items, coupon);
  if (!order.items.length || order.total <= 0) return null;

  return order;
};

/**
 * Turns a Razorpay SDK error into a safe response.
 *
 * Razorpay errors look like `{ error: { code, description, field } }`. The
 * code and description are logged, the client only sees a generic message.
 */
const handleRazorpayError = (
  res,
  error,
  fallback = "Payment provider error",
) => {
  const code = error?.error?.code || error?.code || "unknown";
  const description = error?.error?.description || error?.message || "";
  console.error(`[razorpay] ${code}: ${description}`);
  return res.status(502).json({ success: false, message: fallback });
};

/** Finds the attempt that owns a provider order id. */
const findAttemptByProviderOrder = async (razorpayOrderId) => {
  if (!razorpayOrderId) return null;
  return prisma.paymentAttempt.findUnique({
    where: { razorpayOrderId: String(razorpayOrderId) },
  });
};

/** Finds an attempt by the client generated key that created it. */
const findAttemptByKey = async (attemptKey) => {
  if (!attemptKey) return null;
  return prisma.paymentAttempt.findUnique({
    where: { attemptKey: String(attemptKey) },
  });
};

/** Finds the local payment a provider payment id belongs to. */
const findPaymentForProviderPayment = async (razorpayPaymentId) => {
  if (!razorpayPaymentId) return null;
  return prisma.payment.findFirst({ where: { razorpayPaymentId } });
};

/**
 * GET /api/payments/razorpay/config
 *
 * Tells the storefront whether online payment is available. Only the PUBLIC
 * key id is returned — the key secret never leaves the server.
 */
export const getRazorpayConfig = (req, res) => {
  const configured = isRazorpayConfigured();
  return res.status(200).json({
    success: true,
    data: {
      configured,
      // The key id is public by design — Checkout needs it in the browser.
      keyId: configured ? getPublicKeyId() : null,
      currency: "INR",
      methods: ONLINE_METHODS,
    },
  });
};

/**
 * POST /api/payments/razorpay/order
 *
 * Creates a Razorpay order for the checkout and records the attempt locally.
 *
 * The amount sent to Razorpay is computed here from database prices — the
 * client's number is never used.
 *
 * Every attempt of the same basket needs its own provider order, because
 * Razorpay refuses to reuse a closed order id. The client generated
 * `attemptKey` makes the request idempotent instead: a network retry with the
 * same key returns the same provider order, while a genuine second attempt
 * (the shopper dismissed Checkout and tries again) uses a new key and gets a
 * new provider order.
 */
export const createRazorpayOrder = async (req, res) => {
  const razorpay = getRazorpayClient();
  if (!razorpay) {
    return res.status(503).json({
      success: false,
      message: "Online payment is not configured on the server",
    });
  }

  try {
    const { orderId, method, email, items, coupon, delivery, attemptKey } =
      req.body;

    const invalid = validateOnlinePayment({
      orderId,
      method,
      items,
      email,
      attemptKey,
    });
    if (invalid) {
      return res.status(400).json({ success: false, message: invalid.message });
    }

    const normalisedOrderId = String(orderId).trim();
    const normalisedAttemptKey = String(attemptKey);
    const methodKey = String(method).toLowerCase();

    const order = await priceOrder(items, coupon);
    if (!order) {
      return res.status(400).json({
        success: false,
        message: "One or more products in this order are unavailable",
      });
    }

    const amountInPaise = toPaise(order.total);
    if (amountInPaise < MIN_AMOUNT_PAISE) {
      return res.status(400).json({
        success: false,
        message: "Order total is too low to pay online",
      });
    }

    // A replay of the same attempt key returns the provider order that was
    // already created, so a network retry cannot leave two live orders
    // behind for the same attempt.
    const replayed = await findAttemptByKey(normalisedAttemptKey);
    if (replayed) {
      const replayPayment = await prisma.payment.findUnique({
        where: { id: replayed.paymentId },
      });
      // An attempt key replayed by a different account must not leak or
      // reopen someone else's payment.
      if (replayPayment && replayPayment.userId !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: "This order belongs to another account",
        });
      }
      if (replayPayment?.orderId === normalisedOrderId) {
        return res.status(200).json({
          success: true,
          message: "Payment order already created",
          data: {
            orderId: replayPayment.orderId,
            razorpayOrderId: replayed.razorpayOrderId,
            keyId: getPublicKeyId(),
            amount: replayed.amountPaise,
            currency: "INR",
            total: replayPayment.amount,
          },
        });
      }
      // The key was reused for a different order — refuse it rather than
      // hand the same provider order to two baskets.
      return res.status(409).json({
        success: false,
        message: "This payment attempt key has already been used",
      });
    }

    // One local payment row per order id.
    const existing = await prisma.payment.findUnique({
      where: { orderId: normalisedOrderId },
    });

    // The order id belongs to the account that created it.
    if (existing && existing.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "This order belongs to another account",
      });
    }

    if (existing?.status === PAYMENT_STATUS.PAID) {
      return res.status(409).json({
        success: false,
        message: "This order has already been paid",
      });
    }

    const receipt = normaliseReceipt(`${normalisedOrderId}-${normalisedAttemptKey}`);

    let razorpayOrder;
    try {
      razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt,
        notes: { orderId: normalisedOrderId },
      });
    } catch (error) {
      return handleRazorpayError(
        res,
        error,
        "We could not start the payment. Please try again.",
      );
    }

    const deliveryDetails = cleanDelivery(delivery);

    // A new attempt supersedes whatever the previous attempt did to this
    // order, so the payment row is reset and starts a fresh cycle. A payment
    // that is already PAID never gets here — it was refused above.
    const common = {
      amount: order.total,
      method: methodKey,
      email: email ? String(email).trim().toLowerCase() : null,
      items: order.items,
      status: PAYMENT_STATUS.CREATED,
      subtotal: order.subtotal,
      discount: order.discount,
      shipping: order.shipping,
      coupon: order.coupon,
      provider: "razorpay",
      // The previous attempt's provider payment id and failure reason no
      // longer describe this order.
      razorpayPaymentId: null,
      razorpaySignature: null,
      razorpayMethod: null,
      failureReason: null,
      capturedAt: null,
      ...deliveryDetails,
    };

    const payment = existing
      ? await prisma.payment.update({
          where: { id: existing.id },
          data: common,
        })
      : await prisma.payment.create({
          data: {
            orderId: normalisedOrderId,
            // The account is the authenticated session's, never a client value.
            userId: req.user.id,
            ...common,
          },
        });

    await notify({
      type: "NEW_ORDER",
      title: "New online order",
      message: `Order ${payment.orderId} for ₹${Math.round(payment.amount).toLocaleString("en-IN")} started via ${payment.method}.`,
      link: "/admin/orders",
      data: { orderId: payment.orderId, amount: payment.amount, method: payment.method },
      dedupeKey: `order:${payment.orderId}`,
    });

    try {
      await prisma.paymentAttempt.create({
        data: {
          paymentId: payment.id,
          attemptKey: normalisedAttemptKey,
          razorpayOrderId: razorpayOrder.id,
          amountPaise: amountInPaise,
          status: ATTEMPT_STATUS.CREATED,
        },
      });
    } catch (error) {
      if (error.code === "P2002") {
        // A concurrent request with the same key won the race. Return its
        // provider order instead of creating a second one.
        const winner = await findAttemptByKey(normalisedAttemptKey);
        if (winner) {
          return res.status(200).json({
            success: true,
            message: "Payment order already created",
            data: {
              orderId: normalisedOrderId,
              razorpayOrderId: winner.razorpayOrderId,
              keyId: getPublicKeyId(),
              amount: winner.amountPaise,
              currency: "INR",
              total: payment.amount,
            },
          });
        }
      }
      throw error;
    }

    return res.status(201).json({
      success: true,
      message: "Payment order created",
      data: {
        orderId: payment.orderId,
        razorpayOrderId: razorpayOrder.id,
        keyId: getPublicKeyId(),
        amount: amountInPaise,
        currency: "INR",
        total: order.total,
      },
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/**
 * Applies a provider outcome to a payment row.
 *
 * This is the single place a payment status changes, so the checkout
 * confirmation and the webhook can never disagree. It only moves forward:
 * a PAID payment is never downgraded.
 *
 * @returns {Promise<{ changed: boolean, status: string | null }>}
 */
export const applyPaymentOutcome = async ({
  paymentId,
  razorpayPaymentId,
  status,
  method,
  signature,
  failureReason,
  capturedAt,
}) => {
  if (!paymentId) return { changed: false, status: null };

  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) return { changed: false, status: null };

  const next = resolveTransition(payment.status, status);
  if (!next) {
    // Either already in this state, or the move is not allowed.
    return { changed: false, status: payment.status };
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: next,
      ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
      ...(method ? { razorpayMethod: method } : {}),
      ...(signature ? { razorpaySignature: signature } : {}),
      ...(failureReason ? { failureReason } : {}),
      ...(capturedAt ? { capturedAt } : {}),
    },
  });

  // A captured payment becomes a persistent order. This is idempotent per
  // checkout id, so the verify call and a webhook redelivery that race each
  // other still produce exactly one order.
  let order = null;
  if (next === PAYMENT_STATUS.PAID) {
    order = await ensureOrderFromPayment(updated, {
      paymentStatus: PAYMENT_STATUS.PAID,
    });

    const confirmedOrder =
      order ||
      (await findOrderByCheckoutId(updated.orderId)) || {
        ...updated,
        orderNumber: updated.orderId,
        checkoutId: updated.orderId,
      };

    // Customer receipt + confirmation, and the admin's new-order alert.
    // Every helper is idempotent per order/payment, so webhook retries and a
    // racing verify call can never send the same message twice.
    await queueOrderConfirmation(confirmedOrder);
    await queuePaymentSuccess(updated, confirmedOrder);
    if (order) await queueAdminNewOrder(order);
  }

  if (next === PAYMENT_STATUS.FAILED) {
    await queuePaymentFailed(updated, updated.failureReason);
    await queueAdminPaymentFailed(updated, updated.failureReason);

    // Keyed by the provider payment id when we have one, so a verify call and
    // a webhook redelivery for the same failure collapse into one notice.
    await notify({
      type: "PAYMENT_FAILED",
      title: "Payment failed",
      message: `Payment for order ${payment.orderId} failed${
        updated.failureReason ? ` — ${updated.failureReason}` : ""
      }.`,
      link: "/admin/sales",
      data: {
        orderId: payment.orderId,
        amount: updated.amount,
        reason: updated.failureReason || null,
      },
      dedupeKey: `payment-failed:${
        updated.razorpayPaymentId || payment.orderId
      }`,
    });
  }

  return { changed: true, status: updated.status, order };
};

/**
 * Applies a provider outcome to the attempt that produced it.
 *
 * The attempt status only ever moves forward too, so a late event for an
 * older attempt cannot undo a captured one.
 */
export const applyAttemptOutcome = async ({ attemptId, status }) => {
  if (!attemptId) return { changed: false, status: null };

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { id: attemptId },
  });
  if (!attempt) return { changed: false, status: null };

  const next = resolveAttemptTransition(attempt.status, status);
  if (!next) return { changed: false, status: attempt.status };

  const updated = await prisma.paymentAttempt.update({
    where: { id: attempt.id },
    data: { status: next },
  });

  return { changed: true, status: updated.status };
};

/**
 * POST /api/payments/razorpay/verify
 *
 * Confirms a payment after Razorpay Checkout returns.
 *
 * Three independent checks must pass before anything is marked PAID:
 *  1. the HMAC signature Checkout returned,
 *  2. the attempt belongs to this order, and
 *  3. the payment fetched from Razorpay, which must be captured and for the
 *     exact amount the attempt recorded.
 */
export const verifyRazorpayPayment = async (req, res) => {
  const razorpay = getRazorpayClient();
  if (!razorpay) {
    return res.status(503).json({
      success: false,
      message: "Online payment is not configured on the server",
    });
  }

  try {
    const {
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    } = req.body;

    if (!orderId || !razorpayOrderId || !razorpayPaymentId) {
      return res.status(400).json({
        success: false,
        message: "Missing payment confirmation details",
      });
    }

    const normalisedOrderId = String(orderId).trim();

    const payment = await prisma.payment.findUnique({
      where: { orderId: normalisedOrderId },
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // A signed-in shopper may only confirm their own order.
    if (payment.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "This order belongs to another account",
      });
    }

    const attempt = await findAttemptByProviderOrder(razorpayOrderId);

    // The provider order the browser sent must be one we created, for this
    // very payment.
    if (!attempt || attempt.paymentId !== payment.id) {
      return res.status(400).json({
        success: false,
        message: "Payment does not match this order",
      });
    }

    // Already settled — nothing more to do. This makes a retry harmless.
    if (payment.status === PAYMENT_STATUS.PAID) {
      const order = await findOrderByCheckoutId(payment.orderId);
      return res.status(200).json({
        success: true,
        message: "Payment already confirmed",
        data: { ...payment, total: payment.amount, order: order || null },
      });
    }

    // Check 1 — the signature. Without it nothing is confirmed.
    const signatureValid = verifyPaymentSignature({
      orderId: String(razorpayOrderId),
      paymentId: String(razorpayPaymentId),
      signature: String(razorpaySignature || ""),
    });

    if (!signatureValid) {
      return res.status(400).json({
        success: false,
        message: "Payment signature verification failed",
      });
    }

    // Check 2 — what Razorpay actually says about the payment.
    let providerPayment;
    try {
      providerPayment = await razorpay.payments.fetch(
        String(razorpayPaymentId),
      );
    } catch (error) {
      const notFound = error?.statusCode === 404;
      if (notFound) {
        return res.status(400).json({
          success: false,
          message: "Razorpay does not recognise this payment",
        });
      }
      // The provider could not be reached. Do not guess — let the shopper
      // retry, and let the webhook settle it if they do not.
      console.error("[razorpay] payment fetch failed:", error?.message);
      return res.status(503).json({
        success: false,
        message:
          "We could not confirm the payment yet. Please try again in a moment.",
      });
    }

    if (providerPayment.order_id !== String(razorpayOrderId)) {
      return res.status(400).json({
        success: false,
        message: "Payment does not match this order",
      });
    }

    // Check 3 — the amount must be exactly what this attempt recorded.
    const expectedPaise = attempt.amountPaise;
    if (Number(providerPayment.amount) !== expectedPaise) {
      console.error(
        `[razorpay] amount mismatch for order ${payment.orderId}: expected ${expectedPaise}, got ${providerPayment.amount}`,
      );
      return res.status(400).json({
        success: false,
        message: "Payment amount does not match the order",
      });
    }

    if (providerPayment.status === "failed") {
      await applyAttemptOutcome({
        attemptId: attempt.id,
        status: ATTEMPT_STATUS.FAILED,
      });
      await applyPaymentOutcome({
        paymentId: payment.id,
        status: PAYMENT_STATUS.FAILED,
        razorpayPaymentId: String(razorpayPaymentId),
        method: providerPayment.method,
        signature: String(razorpaySignature || ""),
        failureReason:
          providerPayment.error_description ||
          providerPayment.error_code ||
          "Payment failed",
      });
      return res.status(402).json({
        success: false,
        message:
          providerPayment.error_description ||
          providerPayment.error_code ||
          "The payment could not be completed",
      });
    }

    if (providerPayment.status !== "captured") {
      // Authorized but not captured yet. The webhook will settle it.
      await applyAttemptOutcome({
        attemptId: attempt.id,
        status: ATTEMPT_STATUS.AUTHORIZED,
      });
      await applyPaymentOutcome({
        paymentId: payment.id,
        status: PAYMENT_STATUS.PENDING,
        razorpayPaymentId: String(razorpayPaymentId),
        method: providerPayment.method,
        signature: String(razorpaySignature || ""),
      });
      return res.status(202).json({
        success: true,
        message: "Payment authorized and awaiting capture",
        data: {
          ...payment,
          status: PAYMENT_STATUS.PENDING,
          total: payment.amount,
        },
      });
    }

    await applyAttemptOutcome({
      attemptId: attempt.id,
      status: ATTEMPT_STATUS.CAPTURED,
    });
    const outcome = await applyPaymentOutcome({
      paymentId: payment.id,
      status: PAYMENT_STATUS.PAID,
      razorpayPaymentId: String(razorpayPaymentId),
      method: providerPayment.method,
      signature: String(razorpaySignature || ""),
      capturedAt: new Date(),
    });

    const updated = await prisma.payment.findUnique({
      where: { id: payment.id },
    });

    const order =
      outcome.order || (await findOrderByCheckoutId(payment.orderId));

    return res.status(200).json({
      success: true,
      message: "Payment verified",
      data: {
        ...updated,
        total: updated?.amount ?? payment.amount,
        order,
      },
    });
  } catch (error) {
    if (error.code === "P2002") {
      // This provider payment id is already attached to another order.
      return res.status(409).json({
        success: false,
        message: "This payment has already been recorded",
      });
    }
    return sendServerError(res, error);
  }
};

/**
 * POST /api/payments/razorpay/webhook
 *
 * Receives provider events. The signature is checked against the RAW body
 * before anything is read from the payload.
 *
 * Delivery is at least once, so every event id is claimed in the database
 * first — a repeated delivery is acknowledged and ignored.
 */
export const razorpayWebhook = async (req, res) => {
  if (!isWebhookConfigured()) {
    // Without the secret every event would have to be trusted. Refuse them
    // and let Razorpay retry once the secret is configured.
    console.warn(
      "[razorpay] RAZORPAY_WEBHOOK_SECRET is not set — webhook events are rejected.",
    );
    return res.status(503).json({
      success: false,
      message: "Webhook is not configured",
    });
  }

  const signature = req.get("x-razorpay-signature");
  const rawBody = req.rawBody;

  if (!verifyWebhookSignature(rawBody, signature)) {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook signature",
    });
  }

  const event = req.body?.event;
  const payload = req.body?.payload;

  // Razorpay sends `x-razorpay-event-id`; duplicates share it. The body
  // digest is a fallback so a redelivery is still deduplicated.
  const eventId = req.get("x-razorpay-event-id") || digestBody(rawBody);

  if (!event || !eventId) {
    return res.status(400).json({
      success: false,
      message: "Malformed webhook payload",
    });
  }

  // Claim the event. A duplicate delivery hits the unique index and is
  // acknowledged without being processed again.
  try {
    await prisma.webhookEvent.create({
      data: { eventId, event, status: "PROCESSED" },
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(200).json({
        success: true,
        message: "Event already processed",
      });
    }
    return sendServerError(res, error);
  }

  try {
    if (!HANDLED_EVENTS.has(event)) {
      // An event we do not use still gets a 2xx so Razorpay stops retrying.
      return res.status(200).json({
        success: true,
        message: "Event ignored",
        ignored: true,
      });
    }

    if (event === "payment.captured" || event === "payment.failed") {
      const entity = payload?.payment?.entity || {};

      const attempt = await findAttemptByProviderOrder(entity.order_id);
      const payment = attempt
        ? await prisma.payment.findUnique({ where: { id: attempt.paymentId } })
        : await findPaymentForProviderPayment(entity.id);

      if (!payment) {
        // An event for an order this storefront never created. It still
        // needs a 2xx so Razorpay stops retrying.
        return res.status(200).json({
          success: true,
          message: "Event ignored",
          ignored: true,
        });
      }

      // The money must be exactly what the attempt asked for, and exactly
      // what the local order is worth. A mismatch is never a settlement.
      const expectedPaise = attempt
        ? attempt.amountPaise
        : toPaise(payment.amount);
      const providerAmount = Number(entity.amount);

      if (Number.isFinite(providerAmount) && providerAmount !== expectedPaise) {
        console.error(
          `[razorpay] ${event} amount mismatch for order ${payment.orderId}: expected ${expectedPaise}, got ${providerAmount}`,
        );
        return res.status(200).json({
          success: true,
          message: "Event ignored",
          ignored: true,
        });
      }

      if (attempt && attempt.amountPaise !== toPaise(payment.amount)) {
        console.error(
          `[razorpay] ${event} amount mismatch for order ${payment.orderId}: attempt ${attempt.amountPaise}, order ${toPaise(payment.amount)}`,
        );
        return res.status(200).json({
          success: true,
          message: "Event ignored",
          ignored: true,
        });
      }

      if (event === "payment.captured") {
        if (attempt) {
          await applyAttemptOutcome({
            attemptId: attempt.id,
            status: ATTEMPT_STATUS.CAPTURED,
          });
        }
        const outcome = await applyPaymentOutcome({
          paymentId: payment.id,
          razorpayPaymentId: entity.id,
          status: PAYMENT_STATUS.PAID,
          method: entity.method,
          capturedAt: entity.captured
            ? new Date(entity.captured * 1000)
            : new Date(),
        });
        console.log(
          `[razorpay] payment.captured ${entity.id} -> ${outcome.status ?? "no change"}`,
        );
      } else {
        if (attempt) {
          await applyAttemptOutcome({
            attemptId: attempt.id,
            status: ATTEMPT_STATUS.FAILED,
          });
        }
        const outcome = await applyPaymentOutcome({
          paymentId: payment.id,
          razorpayPaymentId: entity.id,
          status: PAYMENT_STATUS.FAILED,
          method: entity.method,
          failureReason:
            entity.error_description || entity.error_code || "Payment failed",
        });
        console.log(
          `[razorpay] payment.failed ${entity.id} -> ${outcome.status ?? "no change"}`,
        );
      }
    } else if (event === "order.paid") {
      const entity = payload?.order?.entity || {};

      const attempt = await findAttemptByProviderOrder(entity.id);
      const payment = attempt
        ? await prisma.payment.findUnique({ where: { id: attempt.paymentId } })
        : null;

      if (!payment) {
        return res.status(200).json({
          success: true,
          message: "Event ignored",
          ignored: true,
        });
      }

      // The amount Razorpay says it collected must match what we recorded.
      const amountPaid = Number(entity.amount_paid);
      const expectedPaise = attempt ? attempt.amountPaise : toPaise(payment.amount);
      if (Number.isFinite(amountPaid) && amountPaid !== expectedPaise) {
        console.error(
          `[razorpay] order.paid amount mismatch for ${payment.orderId}: expected ${expectedPaise}, got ${amountPaid}`,
        );
        return res.status(200).json({
          success: true,
          message: "Event ignored",
          ignored: true,
        });
      }

      if (attempt) {
        await applyAttemptOutcome({
          attemptId: attempt.id,
          status: ATTEMPT_STATUS.CAPTURED,
        });
      }

      const outcome = await applyPaymentOutcome({
        paymentId: payment.id,
        status: PAYMENT_STATUS.PAID,
        capturedAt: new Date(),
      });
      console.log(
        `[razorpay] order.paid ${entity.id} -> ${outcome.status ?? "no change"}`,
      );
    }

    return res.status(200).json({ success: true, message: "Event processed" });
  } catch (error) {
    // Processing failed — release the claim so Razorpay's retry can run it.
    await prisma.webhookEvent.deleteMany({ where: { eventId } });
    console.error(`[razorpay] failed to process ${event}:`, error?.message);
    return res.status(500).json({
      success: false,
      message: "Failed to process event",
    });
  }
};
