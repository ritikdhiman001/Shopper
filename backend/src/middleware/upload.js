import multer from "multer";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_FILES,
  validateImageFile,
  validateUploadedImages,
} from "../lib/uploads.js";
import {
  ALLOWED_MODEL_TYPES,
  MAX_MODEL_BYTES,
  validateModelFile,
  validateUploadedModel,
} from "../lib/modelUploads.js";

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: MAX_IMAGE_FILES,
    fields: 20,
  },
  fileFilter: (req, file, cb) => {
    // The declared type is only the first check — the bytes are verified in
    // `validateImageUpload` once the file has been buffered.
    const type = String(file.mimetype || "").toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.includes(type)) {
      const error = new Error("Only JPEG, PNG, GIF or WebP images are allowed");
      error.status = 400;
      return cb(error);
    }
    return cb(null, true);
  },
});

/**
 * The uploader used by the product endpoints.
 *
 * A product carries two optional files: the product image and the 3D model.
 * They are buffered in memory like every other upload, so the byte-level
 * validation in `validateProductUpload` can run before anything is stored.
 *
 * The size ceiling is the larger of the two, because multer applies one
 * limit to the whole request; each file is then checked against its own
 * limit afterwards.
 */
export const uploadProduct = multer({
  storage,
  limits: {
    fileSize: Math.max(MAX_IMAGE_BYTES, MAX_MODEL_BYTES),
    files: 2,
    fields: 20,
  },
  fileFilter: (req, file, cb) => {
    const type = String(file.mimetype || "").toLowerCase();
    const isImage = ALLOWED_IMAGE_TYPES.includes(type);
    const isModel = ALLOWED_MODEL_TYPES.includes(type);

    // A browser does not always know the type of a `.glb` file and may send
    // no type at all. The file name then stands in for the declaration; the
    // bytes are checked in `validateProductUpload` either way.
    const name = String(file.originalname || "").toLowerCase();
    const looksLikeModel = name.endsWith(".glb") || name.endsWith(".gltf");
    const modelField = file.fieldname === "model3d";

    if (!isImage && !(isModel || (modelField && looksLikeModel && !type))) {
      const error = new Error(
        "Only JPEG, PNG, GIF or WebP images and GLB or GLTF models are allowed",
      );
      error.status = 400;
      return cb(error);
    }
    return cb(null, true);
  },
});

/**
 * Middleware that verifies the bytes of every uploaded image.
 *
 * @param {{ maxBytes?: number, maxFiles?: number }} [options]
 */
export const validateImageUpload = ({ maxBytes, maxFiles } = {}) => (req, res, next) => {
  const error = validateUploadedImages(req, { maxBytes, maxFiles });
  if (error) {
    return res.status(400).json({ success: false, message: error });
  }
  return next();
};

/**
 * Middleware that verifies the bytes of the optional 3D model.
 *
 * @param {{ maxBytes?: number }} [options]
 */
export const validateModelUpload = ({ maxBytes } = {}) => (req, res, next) => {
  const error = validateUploadedModel(req, { maxBytes });
  if (error) {
    return res.status(400).json({ success: false, message: error });
  }
  return next();
};

/**
 * Middleware that verifies the product image and the optional 3D model.
 *
 * The product endpoints upload both files in one request, so multer puts
 * them in named buckets. Each bucket is checked against its own rules: the
 * image against the image rules, the model against the model rules.
 *
 * @param {{ requireImage?: boolean }} [options]
 */
export const validateProductUpload = ({ requireImage = false } = {}) =>
  (req, res, next) => {
    const image = req.files?.image?.[0] || req.file || null;
    const model = req.files?.model3d?.[0] || null;

    if (!image && requireImage) {
      return res
        .status(400)
        .json({ success: false, message: "Image is required" });
    }

    if (image) {
      const imageError = validateImageFile(image, { maxBytes: MAX_IMAGE_BYTES });
      if (imageError) {
        return res.status(400).json({ success: false, message: imageError });
      }
    }

    if (model) {
      const modelError = validateModelFile(model, { maxBytes: MAX_MODEL_BYTES });
      if (modelError) {
        return res.status(400).json({ success: false, message: modelError });
      }
    }

    return next();
  };

export default upload;
