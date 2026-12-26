import bcrypt from "bcrypt";
import prisma from "../../../PrismaClient.js";
import cloudinary, { isCloudinaryConfigured } from "../../config/cloudinary.js";
import { sendServerError } from "../../lib/errors.js";
import {
  serialiseAddress,
  serialiseProfile,
  validateAddressInput,
  validateProfileInput,
} from "../../lib/profile.js";

const uploadAvatarImage = (file) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "Shopper/Avatars", transformation: [{ width: 400, crop: "limit" }] },
      (error, uploaded) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(uploaded);
      },
    );
    stream.end(file.buffer);
  });

const findOwnedAddress = (id, userId) =>
  prisma.address.findFirst({ where: { id, userId } });

// GET /profile — the signed-in customer's own profile and saved addresses.
export const getMyProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(404).json({ success: false, message: "Account not found" });
    }

    const addresses = await prisma.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });

    return res.status(200).json({
      success: true,
      data: {
        profile: serialiseProfile(user),
        addresses: addresses.map(serialiseAddress),
      },
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// PUT /profile — only name, email and phone can be changed. Role, id and the
// avatar are ignored even if a crafted request includes them.
export const updateMyProfile = async (req, res) => {
  const { values, errors, valid } = validateProfileInput(req.body);
  if (!valid) {
    return res.status(400).json({
      success: false,
      message: "Please check the highlighted fields",
      errors,
    });
  }

  try {
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        name: values.name,
        email: values.email,
        phone: values.phone,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Profile updated",
      data: serialiseProfile(user),
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res
        .status(400)
        .json({ success: false, message: "That email is already in use" });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ success: false, message: "Account not found" });
    }
    return sendServerError(res, error);
  }
};

// PUT /profile/password — verifies the current password before changing it.
export const changeMyPassword = async (req, res) => {
  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");

  if (!currentPassword) {
    return res
      .status(400)
      .json({ success: false, message: "Enter your current password" });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({
      success: false,
      message: "New password must be at least 6 characters",
    });
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(404).json({ success: false, message: "Account not found" });
    }

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      return res
        .status(400)
        .json({ success: false, message: "Current password is incorrect" });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashed },
    });

    return res
      .status(200)
      .json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// POST /profile/avatar — uploads to Cloudinary when configured.
export const uploadMyAvatar = async (req, res) => {
  if (!isCloudinaryConfigured()) {
    return res.status(503).json({
      success: false,
      message: "Photo uploads are not configured yet. Please try again later.",
    });
  }
  if (!req.file) {
    return res
      .status(400)
      .json({ success: false, message: "Choose an image to upload" });
  }
  if (!/^image\//.test(req.file.mimetype || "")) {
    return res
      .status(400)
      .json({ success: false, message: "Only image files are allowed" });
  }

  try {
    const uploaded = await uploadAvatarImage(req.file);
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { avatarUrl: uploaded.secure_url },
    });

    return res.status(200).json({
      success: true,
      message: "Profile photo updated",
      data: serialiseProfile(user),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// GET /profile/addresses
export const listMyAddresses = async (req, res) => {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return res.status(200).json({
      success: true,
      data: addresses.map(serialiseAddress),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// POST /profile/addresses
export const createMyAddress = async (req, res) => {
  const { values, errors, valid } = validateAddressInput(req.body);
  if (!valid) {
    return res.status(400).json({
      success: false,
      message: "Please check the highlighted fields",
      errors,
    });
  }

  const wantsDefault = req.body.isDefault === true;
  const userId = req.user.id;

  try {
    const address = await prisma.$transaction(async (tx) => {
      const count = await tx.address.count({ where: { userId } });
      // The very first address is always the default.
      const makeDefault = wantsDefault || count === 0;
      if (makeDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.create({
        data: { ...values, userId, isDefault: makeDefault },
      });
    });

    return res.status(201).json({
      success: true,
      message: "Address added",
      data: serialiseAddress(address),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// PUT /profile/addresses/:id — ownership is checked before any write.
export const updateMyAddress = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    const existing = await findOwnedAddress(id, userId);
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Address not found" });
    }

    const { values, errors, valid } = validateAddressInput(req.body);
    if (!valid) {
      return res.status(400).json({
        success: false,
        message: "Please check the highlighted fields",
        errors,
      });
    }

    const makeDefault = req.body.isDefault === true || existing.isDefault;
    const address = await prisma.$transaction(async (tx) => {
      if (req.body.isDefault === true) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.update({
        where: { id: existing.id },
        data: { ...values, isDefault: makeDefault },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Address updated",
      data: serialiseAddress(address),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// DELETE /profile/addresses/:id — if the default is removed, the most recent
// remaining address is promoted so the account always has a default.
export const deleteMyAddress = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    const existing = await findOwnedAddress(id, userId);
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Address not found" });
    }

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: existing.id } });
      if (existing.isDefault) {
        const next = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: "desc" },
        });
        if (next) {
          await tx.address.update({
            where: { id: next.id },
            data: { isDefault: true },
          });
        }
      }
    });

    return res.status(200).json({ success: true, message: "Address removed" });
  } catch (error) {
    return sendServerError(res, error);
  }
};

// PUT /profile/addresses/:id/default
export const setDefaultMyAddress = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    const existing = await findOwnedAddress(id, userId);
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Address not found" });
    }

    const address = await prisma.$transaction(async (tx) => {
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return tx.address.update({
        where: { id: existing.id },
        data: { isDefault: true },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Default address updated",
      data: serialiseAddress(address),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};
