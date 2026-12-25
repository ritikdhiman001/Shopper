import prisma from "../../../PrismaClient.js";
import cloudinary from "../../config/cloudinary.js";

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
};

export const addClothes = async (req, res) => {
  try {
    const { name, price, discountPrice, description, category } = req.body;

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
        description: String(description).trim(),
        image: uploadedImage.secure_url,
        category: String(category).toUpperCase(),
      },
    });
    res.status(201).json({
      success: true,
      data: cloth,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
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
      data: clothes,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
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
      data: cloth,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
  }
};

export const updateClothes = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, price, discountPrice, description, category } = req.body;

    const existing = await prisma.clothes.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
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
    res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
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
    res.status(500).json({
      success: false,
      message: "Something went wrong",
      error: error.message,
    });
  }
};
