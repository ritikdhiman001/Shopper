/**
 * Image upload validation.
 *
 * A file's `mimetype` is a claim made by the client, so it is never trusted
 * on its own. Every upload is checked twice:
 *
 *   1. The declared type must be one of the allowed image types.
 *   2. The bytes must actually start with the signature of that type.
 *
 * A file that claims to be a JPEG but contains a script is rejected before it
 * ever reaches the storage provider.
 */

/** 5 MB — the hard ceiling multer enforces for a single file. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Profile photos are shown small, so they get a tighter limit. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/** The most files a single request may carry. */
export const MAX_IMAGE_FILES = 3;

const ascii = (buffer, start, end) =>
  Buffer.from(buffer.subarray(start, end)).toString("latin1");

export const IMAGE_TYPES = {
  "image/jpeg": {
    matches: (buffer) =>
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff,
  },
  "image/png": {
    matches: (buffer) =>
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a,
  },
  "image/gif": {
    matches: (buffer) =>
      buffer.length >= 6 &&
      ["GIF87a", "GIF89a"].includes(ascii(buffer, 0, 6)),
  },
  "image/webp": {
    matches: (buffer) =>
      buffer.length >= 12 &&
      ascii(buffer, 0, 4) === "RIFF" &&
      ascii(buffer, 8, 12) === "WEBP",
  },
};

export const ALLOWED_IMAGE_TYPES = Object.keys(IMAGE_TYPES);

/**
 * Reads the real image type out of the file's first bytes.
 *
 * @param {Buffer} buffer
 * @returns {string | null} the detected mime type, or null when unknown
 */
export const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;
  for (const [type, { matches }] of Object.entries(IMAGE_TYPES)) {
    if (matches(buffer)) return type;
  }
  return null;
};

/**
 * Validates a single uploaded file.
 *
 * @param {{ buffer?: Buffer, mimetype?: string, size?: number } | undefined} file
 * @param {{ maxBytes?: number }} [options]
 * @returns {string | null} a client-safe error message, or null when valid
 */
export const validateImageFile = (file, { maxBytes = MAX_IMAGE_BYTES } = {}) => {
  if (!file) return "Choose an image to upload";

  const declared = String(file.mimetype || "").toLowerCase();
  if (!declared) return "Only image files are allowed";
  if (!ALLOWED_IMAGE_TYPES.includes(declared)) {
    return "Only JPEG, PNG, GIF or WebP images are allowed";
  }

  const buffer = file.buffer;
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return "The uploaded file is empty";
  }

  if (buffer.length > maxBytes) {
    return "Image is too large";
  }
  if (typeof file.size === "number" && file.size > maxBytes) {
    return "Image is too large";
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    return "The file is not a valid image";
  }
  if (detected !== declared) {
    return "The file does not match the declared image type";
  }

  return null;
};

/**
 * Validates every file on a request.
 *
 * @param {import("express").Request} req
 * @param {{ maxBytes?: number, maxFiles?: number }} [options]
 * @returns {string | null}
 */
export const validateUploadedImages = (req, { maxBytes = MAX_IMAGE_BYTES, maxFiles = MAX_IMAGE_FILES } = {}) => {
  const files = [
    ...(req.file ? [req.file] : []),
    ...(Array.isArray(req.files) ? req.files : []),
  ];

  if (files.length > maxFiles) {
    return `You can upload at most ${maxFiles} images`;
  }

  for (const file of files) {
    const error = validateImageFile(file, { maxBytes });
    if (error) return error;
  }

  return null;
};
