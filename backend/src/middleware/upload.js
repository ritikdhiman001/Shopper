import multer from "multer";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_FILES,
  validateUploadedImages,
} from "../lib/uploads.js";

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

export default upload;
