import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { findUserByEmail, normaliseEmail } from "../../lib/email.js";
import { notify } from "../../lib/notifications.js";
import {
  queueAdminNewCustomer,
  queueWelcomeEmail,
} from "../../lib/email/events.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// Register User
export const registerUser = async (req, res) => {
  const { name, phone, address, email, password } = req.body;

  const trimmedName = String(name || "").trim();
  const trimmedEmail = normaliseEmail(email);
  const trimmedPhone = String(phone || "").replace(/\s/g, "");
  const trimmedAddress = String(address || "").trim();

  if (!trimmedName) {
    return res.status(400).json({ success: false, message: "Fill The Name" });
  }
  if (!trimmedEmail) {
    return res.status(400).json({ success: false, message: "Fill The Email" });
  }
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid email address" });
  }
  if (!trimmedAddress) {
    return res.status(400).json({ success: false, message: "Fill The Address" });
  }
  if (!/^\d{10}$/.test(trimmedPhone)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid 10-digit phone number" });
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

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.USERSECRETKEY,
      { expiresIn: "1d" },
    );

    await notify({
      type: "NEW_CUSTOMER",
      title: "New customer registered",
      message: `${user.name} (${user.email}) created an account.`,
      link: "/admin/users",
      data: { userId: user.id, email: user.email },
      dedupeKey: `user:${user.id}`,
    });

    // Email is a side effect: these helpers never throw, so a mail outage
    // cannot stop an account from being created.
    await queueWelcomeEmail(user);
    await queueAdminNewCustomer(user);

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

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Email not registered",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Incorrect password",
      });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.USERSECRETKEY,
      { expiresIn: "1d" },
    );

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

  const trimmedName = String(name || "").trim();
  const trimmedEmail = normaliseEmail(email);
  const trimmedAddress = String(address || "").trim();
  const trimmedPhone = String(phone || "").replace(/\s/g, "");

  if (!trimmedName) {
    return res.status(400).json({ success: false, message: "Fill The Name" });
  }
  if (!trimmedEmail) {
    return res.status(400).json({ success: false, message: "Fill The Email" });
  }
  if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid email address" });
  }
  if (!trimmedAddress) {
    return res.status(400).json({ success: false, message: "Fill The Address" });
  }
  if (!/^\d{10}$/.test(trimmedPhone)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid 10-digit phone number" });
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
