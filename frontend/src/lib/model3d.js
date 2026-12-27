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
 * The HTTP status behind a loader failure, when there is one.
 *
 * three.js raises an `HttpError` that carries the failed `Response`, so both
 * shapes are read. A problem before the request (no WebGL, a dropped socket)
 * has no status and reports `0`.
 *
 * @param {unknown} error
 * @returns {number}
 */
export const modelErrorStatus = (error) => {
  const direct = Number(error?.status);
  if (Number.isFinite(direct) && direct >= 400) return direct;
  const fromResponse = Number(error?.response?.status);
  if (Number.isFinite(fromResponse) && fromResponse >= 400) return fromResponse;
  return 0;
};

/**
 * Turns a viewer failure into something a shopper can understand.
 *
 * The real cause is kept — the HTTP status and the loader's own message — so a
 * failure is diagnosable instead of being hidden behind one vague sentence.
 * The detail always points at the photographs, which show the same product.
 *
 * @param {unknown} error
 * @returns {{ title: string, detail: string, status: number }}
 */
export const describeModelError = (error) => {
  const raw = String(error?.message || "").trim();
  const status = modelErrorStatus(error);
  const photo = "The photographs show the same product.";

  if (error?.code === "MODEL_WEBGL_UNAVAILABLE") {
    return {
      title: "This device cannot display 3D",
      detail: `WebGL is not available in this browser or was blocked by the graphics driver. ${photo}`,
      status,
    };
  }

  if (status === 404) {
    return {
      title: "This 3D model is no longer available",
      detail: `The product's 3D file could not be found on the server (HTTP 404). ${photo}`,
      status,
    };
  }

  if (status >= 500) {
    return {
      title: "The 3D model service is unavailable",
      detail: `The server could not load the model (HTTP ${status}). ${photo}`,
      status,
    };
  }

  if (status >= 400) {
    return {
      title: "The 3D model could not be loaded",
      detail: `The server refused the model (HTTP ${status}). ${photo}`,
      status,
    };
  }

  if (/parse|json|unexpected|magic|invalid|header|gltf/i.test(raw)) {
    return {
      title: "The 3D model file is damaged",
      detail: `The file could not be read as a 3D model${raw ? `: ${raw}` : ""}. ${photo}`,
      status,
    };
  }

  if (/fetch|network|connection|load|timeout/i.test(raw)) {
    return {
      title: "The 3D model could not be downloaded",
      detail: `The connection dropped while the file was loading${raw ? `: ${raw}` : ""}. ${photo}`,
      status,
    };
  }

  return {
    title: "The 3D model could not be shown",
    detail: `${raw || "The file could not be opened on this device."} ${photo}`,
    status,
  };
};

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
