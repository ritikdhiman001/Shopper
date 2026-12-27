import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { findUserByEmail, normaliseEmail } from "../../lib/email.js";
import { notify } from "../../lib/notifications.js";
import {
  normaliseName,
  normalisePhone,
  validateAddress,
  validateName,
  validatePhone,
} from "../../lib/validation.js";
import bcrypt from "bcrypt";
import { signSessionToken } from "../../lib/tokens.js";

/**
 * A bcrypt hash of a value nobody knows.
 *
 * When the submitted email has no account the password is still compared
 * against this hash. That costs the same time as a real comparison, so the
 * response time no longer reveals whether the address is registered.
 */
const UNKNOWN_USER_HASH =
  "$2b$10$S8k7MAvoTwIDrIC6dZpeLu9TAqXkKvVgWK/43eQYK5b//wYV6o206";

/** The single message every failed login returns. */
const LOGIN_FAILED_MESSAGE = "Invalid email or password";

// Register User
export const registerUser = async (req, res) => {
  const { name, phone, address, email, password } = req.body;

  const trimmedName = normaliseName(name);
  const trimmedEmail = normaliseEmail(email);
  const trimmedPhone = normalisePhone(phone);
  const trimmedAddress = String(address || "").trim();

  const nameError = validateName(trimmedName);
  if (nameError) {
    return res.status(400).json({ success: false, message: nameError });
  }
  if (!trimmedEmail) {
    return res.status(400).json({ success: false, message: "Fill The Email" });
  }
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid email address" });
  }
  const addressError = validateAddress(trimmedAddress);
  if (addressError) {
    return res.status(400).json({ success: false, message: addressError });
  }
  const phoneError = validatePhone(trimmedPhone);
  if (phoneError) {
    return res.status(400).json({ success: false, message: phoneError });
  }
  if (!password) {
    return res.status(400).json({ success: false, message: "Fill The Password" });
  }
  if (String(password).length < 6) {
    return res
      .status(400)
      .json({ success: false, message: "Password must be at least 6 characters" });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name: trimmedName,
        phone: trimmedPhone,
        address: trimmedAddress,
        email: trimmedEmail,
        password: hashedPassword,
        role: "USER",
      },
    });

    const token = signSessionToken({ id: user.id, role: user.role });

    await notify({
      type: "NEW_CUSTOMER",
      title: "New customer registered",
      message: `${user.name} (${user.email}) created an account.`,
      link: "/admin/users",
      data: { userId: user.id, email: user.email },
      dedupeKey: `user:${user.id}`,
    });

    return res.status(201).json({
      success: true,
      message: "User Registration Successful",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "Email Already Exists",
      });
    }

    return sendServerError(res, error);
  }
};

// Login User

export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  const normalisedEmail = normaliseEmail(email);

  if (!normalisedEmail) {
    return res.status(400).json({
      success: false,
      message: "Fill The Email Address",
    });
  }
  if (!password) {
    return res.status(400).json({
      success: false,
      message: "Fill The Password",
    });
  }

  try {
    const user = await findUserByEmail(normalisedEmail);

    // The password is always compared, even when no account exists, so the
    // response time does not reveal whether the email is registered.
    const passwordHash = user?.password || UNKNOWN_USER_HASH;
    const isMatch = await bcrypt.compare(String(password), passwordHash);

    // One message for "no such account" and for "wrong password": anything
    // else tells an attacker which addresses are registered.
    if (!user || !isMatch) {
      return res.status(401).json({
        success: false,
        message: LOGIN_FAILED_MESSAGE,
      });
    }

    const token = signSessionToken({ id: user.id, role: user.role });

    return res.status(200).json({
      success: true,
      message: "Login Successful",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// Get User

export const getUser = async (req, res) => {
  try {
    const user = await prisma.user.findMany({
      where: { role: "USER" },
      select: {
        id: true,
        name: true,
        phone: true,
        address: true,
        email: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "User Fetch Successfull",
      data: user,
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// Delete User

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await prisma.user.delete({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "User Delete Successfull",
      data: user,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "User Not Found",
      });
    }
    return sendServerError(res, error);
  }
};

// Update User

export const updateUser = async (req, res) => {
  const { id } = req.params;
  const { name, email, address, phone } = req.body;

  const trimmedName = normaliseName(name);
  const trimmedEmail = normaliseEmail(email);
  const trimmedAddress = String(address || "").trim();
  const trimmedPhone = normalisePhone(phone);

  const nameError = validateName(trimmedName);
  if (nameError) {
    return res.status(400).json({ success: false, message: nameError });
  }
  if (!trimmedEmail) {
    return res.status(400).json({ success: false, message: "Fill The Email" });
  }
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid email address" });
  }
  const addressError = validateAddress(trimmedAddress);
  if (addressError) {
    return res.status(400).json({ success: false, message: addressError });
  }
  const phoneError = validatePhone(trimmedPhone);
  if (phoneError) {
    return res.status(400).json({ success: false, message: phoneError });
  }

  try {
    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        name: trimmedName,
        email: trimmedEmail,
        address: trimmedAddress,
        phone: trimmedPhone,
      },
      select: {
        id: true,
        name: true,
        email: true,
        address: true,
        phone: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "User Updated Successfully",
      data: updatedUser,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "Email Already Exist",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "User Not Found",
      });
    }
    return sendServerError(res, error);
  }
};
