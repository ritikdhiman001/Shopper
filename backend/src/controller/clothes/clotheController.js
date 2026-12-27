import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { withRating, withRatings } from "../../lib/ratings.js";
import cloudinary from "../../config/cloudinary.js";
import { uploadModel, deleteModel, publicIdFromUrl } from "../../lib/modelStorage.js";
import { validateModelUrl } from "../../lib/modelUploads.js";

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

/**
 * Adds the `has3dModel` flag the storefront and the admin studio read to
 * decide whether the 3D viewer is offered for a product.
 */
export const withModelFlag = (product) =>
  product ? { ...product, has3dModel: Boolean(product.model3dUrl) } : product;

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
    const {
      name,
      price,
      discountPrice,
      description,
      category,
      model3dUrl,
    } = req.body;

    const image = req.files?.image?.[0] || req.file;
    const model = req.files?.model3d?.[0] || null;

    if (!image) {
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

    // A model may arrive as an uploaded file or as a link the admin typed
    // in. The link is checked first so a mistyped URL never reaches storage.
    const urlError = validateModelUrl(model3dUrl);
    if (urlError) {
      return res.status(400).json({ success: false, message: urlError });
    }

    const uploadedImage = await uploadImage(image);
    let storedModel = String(model3dUrl || "").trim() || null;
    let storedModelId = null;
    if (model) {
      const uploaded = await uploadModel(model);
      storedModel = uploaded.url;
      storedModelId = uploaded.publicId;
    }

    const cloth = await prisma.clothes.create({
      data: {
        name: String(name).trim(),
        price: Number(price),
        discountPrice: Number(discountPrice),
        description: String(description).trim(),
        image: uploadedImage.secure_url,
        model3dUrl: storedModel,
        model3dPublicId: storedModelId,
        category: String(category).toUpperCase(),
      },
    });
    res.status(201).json({
      success: true,
      data: withModelFlag(cloth),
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
      data: (await withRatings(clothes)).map(withModelFlag),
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
      data: withModelFlag(await withRating(cloth)),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

export const updateClothes = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      price,
      discountPrice,
      description,
      category,
      model3dUrl,
      removeModel3d,
    } = req.body;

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

    const urlError = validateModelUrl(model3dUrl);
    if (urlError) {
      return res.status(400).json({ success: false, message: urlError });
    }

    const image = req.files?.image?.[0] || req.file || null;
    const model = req.files?.model3d?.[0] || null;

    const data = {
      name: String(name).trim(),
      price: Number(price),
      discountPrice: Number(discountPrice),
      description: String(description).trim(),
      category: String(category).toUpperCase(),
    };

    if (image) {
      const uploadedImage = await uploadImage(image);
      data.image = uploadedImage.secure_url;
    }

    // The model is optional, so the product keeps its current one unless a
    // new file is uploaded, a new link is given, or it is explicitly
    // removed.
    if (model) {
      const uploaded = await uploadModel(model);
      data.model3dUrl = uploaded.url;
      data.model3dPublicId = uploaded.publicId;
    } else if (String(model3dUrl || "").trim()) {
      data.model3dUrl = String(model3dUrl).trim();
      // A link that was typed in is not a file of ours, so there is nothing
      // to delete later.
      data.model3dPublicId = null;
    } else if (String(removeModel3d || "").toLowerCase() === "true") {
      data.model3dUrl = null;
      data.model3dPublicId = null;
    }

    const cloth = await prisma.clothes.update({ where: { id }, data });

    // The old file is only removed once the product record is updated, so a
    // failed update never leaves the product without a model.
    if (
      existing.model3dUrl &&
      existing.model3dUrl !== cloth.model3dUrl
    ) {
      // Models stored before the id was kept still carry it in their URL.
      const oldId =
        existing.model3dPublicId || publicIdFromUrl(existing.model3dUrl);
      if (oldId) await deleteModel(oldId);
    }

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: withModelFlag(cloth),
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

    // The stored model goes with the product, so a deleted product does not
    // leave a file behind in the storage.
    if (cloth.model3dUrl) {
      const id =
        cloth.model3dPublicId || publicIdFromUrl(cloth.model3dUrl);
      if (id) await deleteModel(id);
    }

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
