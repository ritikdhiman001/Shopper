import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { notify } from "../../lib/notifications.js";
import { ensureOrderFromPayment } from "../../lib/orders.js";
import {
  queueAdminNewOrder,
  queueOrderConfirmation,
} from "../../lib/email/events.js";
import {
  calculateOrder,
  MAX_LINE_ITEMS,
  MAX_QUANTITY,
} from "../../lib/pricing.js";

export const PAYMENT_METHODS = ["upi", "card", "cod"];

/**
 * Methods this endpoint may record on its own.
 *
 * Only cash on delivery is settled without a provider. UPI and card are paid
 * through Razorpay Checkout and confirmed by the signature-verifying verify
 * endpoint — recording them here as PAID would mean trusting the browser, so
 * they are refused and the storefront is sent to the Razorpay flow.
 */
export const DIRECT_PAYMENT_METHODS = ["cod"];

const isValidMethod = (value) =>
  PAYMENT_METHODS.includes(String(value).toLowerCase());

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

/**
 * Validates the *shape* of a payment request. Deliberately does NOT look at
 * any amount the client sent — the amount is always recomputed on the server
 * from database prices.
 *
 * @returns {{ message: string } | null} an error, or null when the shape is ok
 */
export const validatePayment = ({ orderId, method, items, email }) => {
  if (!orderId || !String(orderId).trim()) {
    return { message: "Order id is required" };
  }
  if (String(orderId).trim().length > 64) {
    return { message: "Order id is too long" };
  }
  if (!isValidMethod(method)) {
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
 * The address a confirmation should go to. Checkout normally sends one; when
 * it does not, the signed-in account's email is the right fallback.
 */
const resolveCustomerEmail = async (req, email) => {
  const provided = email ? String(email).trim().toLowerCase() : null;
  if (provided) return provided;
  try {
    if (!prisma.user?.findUnique) return null;
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { email: true },
    });
    return user?.email ? String(user.email).toLowerCase() : null;
  } catch {
    return null;
  }
};

/**
 * Records a payment for an order placed on the storefront.
 *
 * Security notes:
 * - The amount is NEVER taken from the request. It is recomputed from the
 *   product rows in the database, so a tampered client cannot underpay.
 * - Item names/prices stored on the payment record are the database values,
 *   not the client supplied ones.
 * - Auth is optional: guest checkout is allowed, but when a valid token is
 *   present the payment is linked to the logged in user.
 * - Recording is idempotent per order id — a retried request returns the
 *   original payment instead of creating a duplicate.
 * - Only cash on delivery is recorded here. UPI and card go through Razorpay
 *   Checkout and are confirmed by the server against a verified signature,
 *   so they can never be marked PAID on the strength of a browser request.
 */
export const createPayment = async (req, res) => {
  try {
    const { orderId, method, email, items, coupon, delivery } = req.body;

    const invalid = validatePayment({ orderId, method, items, email });
    if (invalid) {
      return res.status(400).json({ success: false, message: invalid.message });
    }

    const methodKey = String(method).toLowerCase();

    if (!DIRECT_PAYMENT_METHODS.includes(methodKey)) {
      return res.status(400).json({
        success: false,
        message:
          "Online payments must be completed through Razorpay Checkout.",
      });
    }

    const normalisedOrderId = String(orderId).trim();

    // Idempotency: never record the same order twice.
    const existing = await prisma.payment.findUnique({
      where: { orderId: normalisedOrderId },
    });

    // The checkout id belongs to the account that created it. A different
    // signed-in user may not read or overwrite it, even with a guessed id.
    if (existing && existing.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "This order belongs to another account",
      });
    }

    // A cash-on-delivery order that was already recorded is returned as it
    // is — a retried request must not create a second row.
    //
    // A row that belongs to a different provider (an earlier online attempt
    // the shopper abandoned) is not a COD order, so it is re-recorded below
    // instead of being handed back with the wrong status.
    if (existing && existing.method === methodKey) {
      // The order may not exist yet if an earlier attempt recorded the payment
      // and then failed before creating the order, so make sure it is there.
      const order = await ensureOrderFromPayment(existing, {
        paymentStatus: existing.status,
      });
      if (order) {
        await queueOrderConfirmation(order);
        await queueAdminNewOrder(order);
      }
      return res.status(200).json({
        success: true,
        message: "Payment already recorded",
        data: {
          ...existing,
          // The stored breakdown is authoritative — always report it back so
          // the client never falls back to its own arithmetic.
          total: existing.amount,
          order,
        },
      });
    }

    // Authoritative product records for everything the client asked for.
    const requestedIds = [...new Set(items.map((item) => String(item.id)))];
    const products = await prisma.clothes.findMany({
      where: { id: { in: requestedIds } },
    });

    const found = new Set(products.map((p) => p.id));
    const missing = requestedIds.filter((id) => !found.has(id));
    if (missing.length) {
      return res.status(400).json({
        success: false,
        message: `Unknown product${missing.length > 1 ? "s" : ""} in order`,
      });
    }

    // Recalculate every money figure from the database.
    const order = calculateOrder(products, items, coupon);

    if (!order.items.length || order.total <= 0) {
      return res.status(400).json({
        success: false,
        message: "Order total must be greater than zero",
      });
    }

    const deliveryDetails = cleanDelivery(delivery);
    const customerEmail = await resolveCustomerEmail(req, email);

    const record = {
      amount: order.total,
      method: methodKey,
      email: customerEmail,
      items: order.items,
      // Cash on delivery is not a settled payment.
      status: "PENDING",
      provider: "cod",
      subtotal: order.subtotal,
      discount: order.discount,
      shipping: order.shipping,
      coupon: order.coupon,
      ...deliveryDetails,
    };

    // The order id is unique, so an order that already exists is updated
    // rather than duplicated. This happens when a shopper first tried to pay
    // online, abandoned it, and then chose cash on delivery.
    const payment = existing
      ? await prisma.payment.update({
          where: { id: existing.id },
          data: {
            ...record,
            // The provider fields belong to the abandoned online attempt and
            // must not be carried over to this order.
            razorpayPaymentId: null,
            razorpaySignature: null,
            razorpayMethod: null,
            failureReason: null,
            capturedAt: null,
          },
        })
      : await prisma.payment.create({
          data: {
            orderId: normalisedOrderId,
            // The account is the authenticated session's, never a client value.
            userId: req.user.id,
            ...record,
          },
        });

    // Persist the order now that the checkout is accepted. This is idempotent
    // per checkout id, so a retried request cannot create a second order.
    const orderRecord = await ensureOrderFromPayment(payment, {
      paymentStatus: payment.status,
    });

    await notify({
      type: "NEW_ORDER",
      title: "New order placed",
      message: `Order ${payment.orderId} for ₹${Math.round(payment.amount).toLocaleString("en-IN")} via cash on delivery.`,
      link: "/admin/orders",
      data: {
        orderId: payment.orderId,
        orderNumber: orderRecord?.orderNumber || null,
        amount: payment.amount,
        method: payment.method,
      },
      dedupeKey: `order:${payment.orderId}`,
    });

    // Customer confirmation and the admin alert. Both are idempotent per order.
    if (orderRecord) {
      await queueOrderConfirmation(orderRecord);
      await queueAdminNewOrder(orderRecord);
    }

    return res.status(201).json({
      success: true,
      message: "Payment recorded",
      data: {
        ...payment,
        // Return the authoritative breakdown so the client can reconcile.
        total: order.total,
        order: orderRecord,
      },
    });
  } catch (error) {
    // Unique-constraint race: two identical requests landed at once.
    if (error.code === "P2002") {
      const existing = await prisma.payment.findUnique({
        where: { orderId: String(req.body?.orderId || "").trim() },
      });
      if (existing) {
        if (existing.userId !== req.user.id) {
          return res.status(403).json({
            success: false,
            message: "This order belongs to another account",
          });
        }
        const order = await ensureOrderFromPayment(existing, {
          paymentStatus: existing.status,
        });
        return res.status(200).json({
          success: true,
          message: "Payment already recorded",
          data: { ...existing, total: existing.amount, order },
        });
      }
    }
    return sendServerError(res, error);
  }
};

/** Admin only: list the most recent payments. */
export const listPayments = async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);

    const payments = await prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    const totals = await prisma.payment.aggregate({
      _sum: { amount: true },
      _count: { _all: true },
    });

    const totalPayments = totals._count._all || 0;

    return res.status(200).json({
      success: true,
      data: payments,
      totalAmount: totals._sum.amount || 0,
      totalPayments,
      limit,
      // The totals cover every payment while `data` is truncated, so the client
      // needs to know it is not looking at the full list.
      hasMore: totalPayments > payments.length,
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};
