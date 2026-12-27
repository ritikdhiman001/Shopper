/**
 * The endpoint that streams a product's 3D model to the viewer.
 *
 * The model lives in Cloudinary, but the browser never fetches it from
 * there: the viewer asks the API for `/clothes/:id/model3d` and the API
 * relays the bytes. That keeps the cross-origin rules of the CDN out of the
 * picture and lets the API answer a product without a model with a clean
 * 404 instead of a browser error.
 */
import { Readable } from "node:stream";
import prisma from "../../../PrismaClient.js";
import { modelExtension } from "../../lib/modelUploads.js";

/** How long the API waits for the storage provider before giving up. */
export const MODEL_FETCH_TIMEOUT_MS = 20000;

/** The content type used for each model format. */
const CONTENT_TYPES = {
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

/**
 * The content type for a model URL.
 *
 * @param {string} url
 * @returns {string}
 */
export const modelContentType = (url) => {
  const extension = modelExtension(String(url || "").split("?")[0]);
  return CONTENT_TYPES[extension] || "application/octet-stream";
};

/**
 * Builds the handler that streams a model.
 *
 * The storage fetch is injected so the handler can be tested without a
 * network or a Cloudinary account.
 *
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [deps]
 */
export const createModelStreamHandler = ({
  fetchImpl = globalThis.fetch,
  timeoutMs = MODEL_FETCH_TIMEOUT_MS,
  lookupProduct = (id) => prisma.clothes.findUnique({ where: { id } }),
} = {}) =>
  async (req, res) => {
    const { id } = req.params;

    let product = null;
    try {
      product = await lookupProduct(id);
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Could not load the 3D model",
      });
    }

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (!product.model3dUrl) {
      return res.status(404).json({
        success: false,
        message: "This product has no 3D model",
      });
    }

    let upstream = null;
    try {
      upstream = await fetchImpl(product.model3dUrl, {
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "follow",
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: "The 3D model could not be loaded right now",
      });
    }

    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({
        success: false,
        message: "The 3D model could not be loaded right now",
      });
    }

    res.status(200);
    res.setHeader("Content-Type", modelContentType(product.model3dUrl));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");

    const length = upstream.headers.get("content-length");
    if (length) res.setHeader("Content-Length", length);

    // The upstream body is a web stream; it is piped straight through so the
    // file is never buffered in memory on the server.
    const stream = Readable.fromWeb(upstream.body);
    stream.on("error", () => res.destroy());
    stream.pipe(res);

    return undefined;
  };

export const getClothesModel3d = createModelStreamHandler();
