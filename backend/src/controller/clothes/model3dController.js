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
import {
  isStreamableModelUrl,
  modelExtension,
} from "../../lib/modelUploads.js";

/** How long the API waits for the storage provider before giving up. */
export const MODEL_FETCH_TIMEOUT_MS = 20000;

/** How many redirects the storage provider may send before giving up. */
export const MAX_MODEL_REDIRECTS = 3;

/** The content type used for each model format. */
const CONTENT_TYPES = {
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

/**
 * The content type for a model URL.
 *
 * A stored Cloudinary `raw` URL may have no extension at all, so the caller
 * supplies what the file really is. Uploads are validated as glTF before they
 * are stored, and the viewer opens `.glb`, so an extensionless stream is
 * served as a binary glTF rather than the vague `application/octet-stream`.
 *
 * @param {string} url
 * @param {string} [fallback]
 * @returns {string}
 */
export const modelContentType = (url, fallback = "application/octet-stream") => {
  const extension = modelExtension(String(url || "").split("?")[0]);
  return CONTENT_TYPES[extension] || fallback;
};

/**
 * Builds the handler that streams a model.
 *
 * The storage fetch is injected so the handler can be tested without a
 * network or a Cloudinary account.
 *
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [deps]
 */
const fetchModel = async (url, { fetchImpl, signal }) => {
  // Redirects are followed here rather than by `fetch`, so every hop is
  // checked: a stored link (or a compromised host) cannot point the server
  // at an internal address. The extension is not checked — a stored Cloudinary
  // `raw` URL often has none, and the bytes were validated at upload time.
  let target = url;
  for (let hop = 0; hop <= MAX_MODEL_REDIRECTS; hop += 1) {
    if (!isStreamableModelUrl(target)) return null;
    const response = await fetchImpl(target, { signal, redirect: "manual" });
    const status = Number(response.status ?? 200);
    if (status < 300 || status >= 400) return response;

    const location = response.headers.get("location");
    if (!location) return null;
    target = new URL(location, target).toString();
  }
  return null;
};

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
      upstream = await fetchModel(product.model3dUrl, {
        fetchImpl,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      upstream = null;
    }

    if (!upstream || !upstream.ok || !upstream.body) {
      return res.status(502).json({
        success: false,
        message: "The 3D model could not be loaded right now",
      });
    }

    res.status(200);
    res.setHeader(
      "Content-Type",
      modelContentType(product.model3dUrl, "model/gltf-binary"),
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");

    // A compressed upstream body would be decompressed by `fetch`, so the
    // declared length would no longer describe the bytes that are sent on.
    // The header is only passed along when the body is untouched.
    const length = upstream.headers.get("content-length");
    const encoded = upstream.headers.get("content-encoding");
    if (length && (!encoded || encoded === "identity")) {
      res.setHeader("Content-Length", length);
    }

    // The upstream body is a web stream; it is piped straight through so the
    // file is never buffered in memory on the server.
    const stream = Readable.fromWeb(upstream.body);
    stream.on("error", () => res.destroy());

    // A shopper who leaves the page mid-download should stop the relay, not
    // keep pulling the file from the storage provider.
    const cancelUpstream = () => {
      stream.destroy();
      Promise.resolve(upstream.body?.cancel?.()).catch(() => {});
    };
    res.on("close", cancelUpstream);

    stream.pipe(res);

    return undefined;
  };

export const getClothesModel3d = createModelStreamHandler();
