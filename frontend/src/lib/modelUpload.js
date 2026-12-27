/**
 * The rules for a 3D model file in the admin studio.
 *
 * The checks here are the same ones the server applies, so a file that would
 * be refused by the API is refused in the browser first — the shopper never
 * sees a failed upload.
 */

/** 25 MB — the same ceiling the server enforces. */
export const MAX_MODEL_BYTES = 25 * 1024 * 1024;

/** The file types the viewer can open. */
export const MODEL_EXTENSIONS = [".glb", ".gltf"];

/**
 * The extension of a file name.
 *
 * @param {string} name
 * @returns {string} the lower-cased extension, including the dot
 */
export const modelExtension = (name = "") => {
  const dot = String(name || "").lastIndexOf(".");
  return dot === -1 ? "" : String(name).slice(dot).toLowerCase();
};

/**
 * Checks a model file before it is uploaded.
 *
 * @param {File} file
 * @returns {string | null} an error message, or null when the file is fine
 */
export const validateModelFile = (file) => {
  if (!file) return "Choose a 3D model to upload";

  const extension = modelExtension(file.name);
  if (!MODEL_EXTENSIONS.includes(extension)) {
    return "Only .glb and .gltf models are allowed";
  }
  if (file.size > MAX_MODEL_BYTES) {
    return "The 3D model is too large (25 MB is the limit)";
  }
  if (file.size === 0) return "The 3D model is empty";
  return null;
};
