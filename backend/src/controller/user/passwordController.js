import bcrypt from "bcrypt";
import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { findUserByEmail, normaliseEmail } from "../../lib/email.js";
import { generateResetToken, hashResetToken } from "../../lib/email/tokens.js";
import { queuePasswordResetEmail } from "../../lib/email/events.js";

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
const MIN_PASSWORD = 6;

const resetTtlMinutes = () => {
  const value = Number(process.env.PASSWORD_RESET_TTL_MINUTES);
  return Number.isInteger(value) && value > 0 ? Math.min(value, 24 * 60) : 60;
};

/**
 * POST /api/forgot-password
 *
 * Always answers with the same message so the endpoint cannot be used to
 * discover which email addresses have an account.
 */
export const forgotPassword = async (req, res) => {
  const email = normaliseEmail(req.body?.email);
  const generic = {
    success: true,
    message:
      "If an account exists for that email, a password reset link is on its way.",
  };

  if (!email || !EMAIL_PATTERN.test(email)) {
    // Same generic response, but do not pretend a mail was sent.
    return res.status(200).json(generic);
  }

  try {
    const user = await findUserByEmail(email);
    if (!user) return res.status(200).json(generic);

    const { raw, hash } = generateResetToken();
    const ttl = resetTtlMinutes();
    const expiresAt = new Date(Date.now() + ttl * 60_000);

    const client = prisma.passwordResetToken;
    if (client && typeof client.create === "function") {
      // Housekeeping: drop expired tokens for this user so the table cannot
      // grow without bound.
      if (typeof client.deleteMany === "function") {
        await client
          .deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
          .catch(() => {});
      }
      await client.create({ data: { userId: user.id, tokenHash: hash, expiresAt } });
    }

    await queuePasswordResetEmail(user, raw, { expiresInMinutes: ttl });

    return res.status(200).json(generic);
  } catch (error) {
    // Never leak whether the account exists, but log the real problem.
    console.error("[password-reset] request failed:", error?.message || error);
    return res.status(200).json(generic);
  }
};

/**
 * POST /api/reset-password
 *
 * Consumes a single-use token and replaces the password.
 */
export const resetPassword = async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const password = String(req.body?.password || "");

  if (!token) {
    return res.status(400).json({ success: false, message: "A reset token is required" });
  }
  if (password.length < MIN_PASSWORD) {
    return res.status(400).json({
      success: false,
      message: `Password must be at least ${MIN_PASSWORD} characters`,
    });
  }

  const invalid = {
    success: false,
    message: "This reset link is invalid or has expired",
  };

  try {
    const client = prisma.passwordResetToken;
    if (!client || typeof client.findUnique !== "function") {
      return res.status(400).json(invalid);
    }

    const record = await client.findUnique({
      where: { tokenHash: hashResetToken(token) },
    });

    if (!record || record.usedAt || new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(400).json(invalid);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: record.userId },
      data: { password: hashedPassword },
    });

    // Consume this token and invalidate any other outstanding ones.
    await client.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    if (typeof client.updateMany === "function") {
      await client
        .updateMany({
          where: { userId: record.userId, usedAt: null, id: { not: record.id } },
          data: { usedAt: new Date() },
        })
        .catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: "Your password has been updated. You can sign in now.",
    });
  } catch (error) {
    if (error?.code === "P2025") {
      return res.status(400).json(invalid);
    }
    return sendServerError(res, error);
  }
};
