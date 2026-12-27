/**
 * Helpers for the interactive 3D product experience.
 *
 * The viewer is an optional extra: a product without a model simply keeps
 * showing its photograph. Every decision about whether the viewer can run —
 * is there a model, is its format supported, is the device able to draw it —
 * is made here so the components stay small and the rules stay in one place.
 */
import { API_BASE } from "./api.js";

/** The glTF containers the viewer can open. */
export const MODEL_EXTENSIONS = [".glb", ".gltf"];

/** The content types the API serves a model with. */
export const MODEL_CONTENT_TYPES = ["model/gltf-binary", "model/gltf+json"];

/**
 * The extension of a model URL.
 *
 * The query string and the fragment are ignored, so a signed link still
 * reports its real file type.
 *
 * @param {unknown} url
 * @returns {string} the lower-cased extension, including the dot
 */
export const modelExtension = (url) => {
  const raw = String(url || "");
  const clean = raw.split(/[?#]/)[0];

  // A full URL is looked at by its path only: the dots in a host name
  // (`cdn.example.com`) say nothing about the file type.
  let path = clean;
  if (/^https?:\/\//i.test(clean)) {
    try {
      path = new URL(clean).pathname;
    } catch {
      path = clean;
    }
  }

  const dot = path.lastIndexOf(".");
  if (dot === -1) return "";
  return path.slice(dot).toLowerCase();
};

/**
 * True when the URL points at a format the viewer can open.
 *
 * A URL without an extension is not rejected: the viewer tries it and
 * reports a clean error if the file turns out to be unreadable.
 *
 * @param {unknown} url
 * @returns {boolean}
 */
export const isSupportedModelUrl = (url) => {
  const extension = modelExtension(url);
  if (!extension) return true;
  return MODEL_EXTENSIONS.includes(extension);
};

/**
 * True when the product carries a 3D model.
 *
 * @param {{ has3dModel?: boolean, model3dUrl?: string } | null | undefined} product
 * @returns {boolean}
 */
export const has3dModel = (product) => {
  if (!product) return false;
  if (typeof product.has3dModel === "boolean") return product.has3dModel;
  return Boolean(product.model3dUrl);
};

/**
 * The API path that streams the model of a product.
 *
 * The model is fetched through the API rather than straight from the CDN,
 * so the viewer never depends on the cross-origin rules of the storage
 * provider.
 *
 * @param {string} productId
 * @returns {string}
 */
export const modelStreamPath = (productId) =>
  `/clothes/${encodeURIComponent(String(productId || ""))}/model3d`;

/**
 * The absolute URL of the model stream.
 *
 * @param {string} productId
 * @returns {string}
 */
export const modelStreamUrl = (productId) =>
  `${API_BASE}${modelStreamPath(productId)}`;

/**
 * True when the device is a phone or a small tablet.
 *
 * The viewer renders fewer pixels and skips the expensive shadows on those
 * devices, which keeps the frame rate usable on a mid-range phone.
 *
 * @param {number} [width]
 * @returns {boolean}
 */
export const isCompactDevice = (width) => {
  const size =
    typeof width === "number" ? width : globalThis.innerWidth || 1024;
  return size < 768;
};
