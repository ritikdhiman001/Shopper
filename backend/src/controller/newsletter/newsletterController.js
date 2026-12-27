import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

export const validateEmail = (email) => {
  const value = String(email || "")
    .trim()
    .toLowerCase();
  if (!value) return { error: "Enter your email address" };
  if (value.length > 254) return { error: "That email address is too long" };
  if (!EMAIL_PATTERN.test(value)) {
    return { error: "Enter a valid email address" };
  }
  return { value };
};

/**
 * Adds an email to the newsletter list. Subscribing twice is not an error —
 * the endpoint is idempotent.
 */
export const subscribeNewsletter = async (req, res) => {
  try {
    const { email } = req.body;

    const { value, error } = validateEmail(email);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email: value },
    });

    if (existing) {
      return res.status(200).json({
        success: true,
        message: "You are already on the list",
        data: { email: value },
      });
    }

    await prisma.newsletterSubscriber.create({ data: { email: value } });

    return res.status(201).json({
      success: true,
      message: "Subscribed to the newsletter",
      data: { email: value },
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(200).json({
        success: true,
        message: "You are already on the list",
      });
    }
    return sendServerError(res, error);
  }
};

/** Admin only: list subscribers. */
export const listSubscribers = async (req, res) => {
  try {
    const subscribers = await prisma.newsletterSubscriber.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { id: true, email: true, createdAt: true },
    });

    return res.status(200).json({
      success: true,
      data: subscribers,
      totalSubscribers: subscribers.length,
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};
