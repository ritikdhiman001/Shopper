import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { withRating, withRatings } from "../../lib/ratings.js";
import cloudinary from "../../config/cloudinary.js";

<<<<<<< HEAD
const parseSizes = (sizes) => {
  if (!sizes) return [];
  if (Array.isArray(sizes)) return sizes;
  if (typeof sizes === "string") {
    try {
      const parsed = JSON.parse(sizes);
      if (Array.isArray(parsed)) return parsed;
      return [parsed];
    } catch {
      return sizes.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
=======
const CATEGORIES = ["MEN", "WOMEN", "KIDS"];

const isValidCategory = (value) => CATEGORIES.includes(String(value).toUpperCase());

const uploadImage = (file) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "Products" },
      (error, uploadedImage) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(uploadedImage);
      },
    );
    stream.end(file.buffer);
  });

export const validateProduct = ({ name, price, discountPrice, description, category }) => {
  if (!name || !String(name).trim()) return "Product name is required";
  if (!description || !String(description).trim())
    return "Product description is required";
  if (!category || !isValidCategory(category))
    return "Category must be one of MEN, WOMEN or KIDS";

  const original = Number(price);
  const discounted = Number(discountPrice);
  if (!Number.isFinite(original) || original <= 0)
    return "Price must be a positive number";
  if (!Number.isFinite(discounted) || discounted <= 0)
    return "Discount price must be a positive number";
  if (discounted > original)
    return "Discount price cannot be greater than the original price";

  return null;
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
};

export const addClothes = async (req, res) => {
  try {
    const { name, price, discountPrice, description, category, sizes } = req.body;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Image is required",
      });
    }

    const invalid = validateProduct({
      name,
      price,
      discountPrice,
      description,
      category,
    });
    if (invalid) {
      return res.status(400).json({ success: false, message: invalid });
    }

    const uploadedImage = await uploadImage(req.file);

    const cloth = await prisma.clothes.create({
      data: {
        name: String(name).trim(),
        price: Number(price),
        discountPrice: Number(discountPrice),
<<<<<<< HEAD
        description,
        image: result.secure_url,
        category,
        sizes: parseSizes(sizes),
=======
        description: String(description).trim(),
        image: uploadedImage.secure_url,
        category: String(category).toUpperCase(),
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
      },
    });
    res.status(201).json({
      success: true,
      data: cloth,
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

export const getClothes = async (req, res) => {
  try {
    const { category } = req.query;

    if (category && !isValidCategory(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category",
      });
    }

    const clothes = await prisma.clothes.findMany({
      where: category ? { category: String(category).toUpperCase() } : {},
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      success: true,
      data: await withRatings(clothes),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

export const getClothesById = async (req, res) => {
  try {
    const { id } = req.params;
    const cloth = await prisma.clothes.findUnique({
      where: { id },
    });

    if (!cloth) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Cloth fetch Successfull",
      data: await withRating(cloth),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

export const updateClothes = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, price, discountPrice, description, category, sizes } = req.body;

    const existing = await prisma.clothes.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

<<<<<<< HEAD
    const cloth = await prisma.clothes.update({
      where: { id },
      data: {
        name,
        price: Number(price),
        discountPrice: Number(discountPrice),
        description,
        category,
        ...(sizes !== undefined && { sizes: parseSizes(sizes) }),
        ...(imageUrl && { image: imageUrl }),
      },
=======
    const invalid = validateProduct({
      name,
      price,
      discountPrice,
      description,
      category,
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
    });
    if (invalid) {
      return res.status(400).json({ success: false, message: invalid });
    }

    const data = {
      name: String(name).trim(),
      price: Number(price),
      discountPrice: Number(discountPrice),
      description: String(description).trim(),
      category: String(category).toUpperCase(),
    };

    if (req.file) {
      const uploadedImage = await uploadImage(req.file);
      data.image = uploadedImage.secure_url;
    }

    const cloth = await prisma.clothes.update({ where: { id }, data });

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: cloth,
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

export const deleteClothes = async (req, res) => {
  try {
    const { id } = req.params;
    const cloth = await prisma.clothes.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: "Product deleted successfully",
      data: cloth,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }
    return sendServerError(res, error);
  }
};
