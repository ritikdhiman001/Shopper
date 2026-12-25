import prisma from "../../../PrismaClient.js";

export const PAYMENT_METHODS = ["upi", "card", "cod"];

const isValidMethod = (value) =>
  PAYMENT_METHODS.includes(String(value).toLowerCase());

/** Validates a payment payload and returns an error message, or null. */
export const validatePayment = ({ orderId, amount, method, items }) => {
  if (!orderId || !String(orderId).trim()) return "Order id is required";

  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0)
    return "Amount must be a positive number";

  if (!isValidMethod(method)) return "Unsupported payment method";

  if (!Array.isArray(items) || items.length === 0)
    return "Order must contain at least one item";

  return null;
};

/**
 * Records a payment for an order placed on the storefront.
 * Auth is optional: guest checkout is allowed, but when a token is present
 * the payment is linked to the logged in user.
 */
export const createPayment = async (req, res) => {
  try {
    const { orderId, amount, method, email, items } = req.body;

    const invalid = validatePayment({ orderId, amount, method, items });
    if (invalid) {
      return res.status(400).json({
        success: false,
        message: invalid,
      });
    }

    const payment = await prisma.payment.create({
      data: {
        orderId: String(orderId).trim(),
        userId: req.user?.id || null,
        amount: Number(amount),
        method: String(method).toLowerCase(),
        email: email ? String(email).trim() : null,
        items,
        status: String(method).toLowerCase() === "cod" ? "PENDING" : "PAID",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Payment recorded",
      data: payment,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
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

    return res.status(200).json({
      success: true,
      data: payments,
      totalAmount: totals._sum.amount || 0,
      totalPayments: totals._count._all,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
  }
};
