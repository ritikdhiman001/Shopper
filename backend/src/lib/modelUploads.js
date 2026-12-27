/**
 * 3D model validation.
 *
 * A 3D model is uploaded by an admin and later streamed to the shopper's
 * browser, so the same two-step check used for images applies: the declared
 * type must be allowed, and the bytes must really be a glTF file.
 *
 * Two container formats are supported:
 *
 *   - `.glb`  — the binary form of glTF. One self-contained file, which is
 *               what the viewer prefers because nothing else has to resolve.
 *   - `.gltf` — the JSON form of glTF. It is accepted when it is valid JSON
 *               with a glTF `asset` block. External resources (a `.bin` or a
 *               texture beside the file) cannot be resolved by the viewer, so
 *               the admin is told to pack the model as a `.glb`.
 */

/** 25 MB — the hard ceiling for a single 3D model file. */
export const MAX_MODEL_BYTES = 25 * 1024 * 1024;

/** The file extensions the viewer can open. */
export const MODEL_EXTENSIONS = [".glb", ".gltf"];

/** The mime types a browser may report for a glTF model. */
export const MODEL_TYPES = {
  "model/gltf-binary": { extensions: [".glb"] },
  "model/gltf+json": { extensions: [".gltf"] },
  "application/json": { extensions: [".gltf"] },
  // A generic binary type is used by some browsers for both forms, so it
  // accepts either.
  "application/octet-stream": { extensions: [".glb", ".gltf"] },
};

export const ALLOWED_MODEL_TYPES = Object.keys(MODEL_TYPES);

const ascii = (buffer, start, end) =>
  Buffer.from(buffer.subarray(start, end)).toString("latin1");

/**
 * The glTF magic number: the ASCII "glTF" at the start of a `.glb` file.
 */
const GLB_MAGIC = "glTF";

/**
 * Reads the extension of a file name.
 *
 * @param {string} name
 * @returns {string} the lower-cased extension, including the dot
 */
export const modelExtension = (name = "") => {
  const raw = String(name || "");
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
  return dot === -1 ? "" : path.slice(dot).toLowerCase();
};

/**
 * True when the name looks like a glTF model the viewer can open.
 *
 * @param {string} name
 * @returns {boolean}
 */
export const isSupportedModelName = (name) =>
  MODEL_EXTENSIONS.includes(modelExtension(name));

/**
 * Detects the real format of a model file from its bytes.
 *
 * @param {Buffer} buffer
 * @returns {"glb" | "gltf" | null}
 */
export const detectModelFormat = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;

  if (ascii(buffer, 0, 4) === GLB_MAGIC) return "glb";

  // A `.gltf` file is JSON. It only counts as glTF when it carries the
  // `asset` block that every glTF document has.
  const head = ascii(buffer, 0, Math.min(buffer.length, 4096)).trim();
  if (!head.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(buffer.toString("utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.asset || typeof parsed.asset.version !== "string") return null;
    return "gltf";
  } catch {
    return null;
  }
};

/**
 * Validates a single uploaded model file.
 *
 * @param {{ buffer?: Buffer, mimetype?: string, size?: number, originalname?: string } | undefined} file
 * @param {{ maxBytes?: number }} [options]
 * @returns {string | null} a client-safe error message, or null when valid
 */
export const validateModelFile = (
  file,
  { maxBytes = MAX_MODEL_BYTES } = {},
) => {
  if (!file) return "Choose a 3D model to upload";

  const extension = modelExtension(file.originalname);
  let declared = String(file.mimetype || "").toLowerCase();

  // Some browsers send no mime type for a `.glb` file at all. The file name
  // then stands in for the declaration; the bytes are checked either way.
  if (!declared && MODEL_EXTENSIONS.includes(extension)) {
    declared = extension === ".glb" ? "model/gltf-binary" : "model/gltf+json";
  }

  if (!declared) return "Only GLB and GLTF models are allowed";
  if (!ALLOWED_MODEL_TYPES.includes(declared)) {
    return "Only GLB and GLTF models are allowed";
  }

  const buffer = file.buffer;
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return "The uploaded model is empty";
  }

  if (buffer.length > maxBytes) return "The 3D model is too large";
  if (typeof file.size === "number" && file.size > maxBytes) {
    return "The 3D model is too large";
  }

  const detected = detectModelFormat(buffer);
  if (!detected) return "The file is not a valid glTF model";

  if (extension && !MODEL_EXTENSIONS.includes(extension)) {
    return "Only GLB and GLTF models are allowed";
  }

  // The declared type and the bytes have to agree, so a mislabelled file is
  // refused instead of being stored and failing later in the viewer.
  const expected = MODEL_TYPES[declared]?.extensions || [];
  const actual = detected === "glb" ? ".glb" : ".gltf";
  if (expected.length && !expected.includes(actual)) {
    return "The file does not match the declared model type";
  }

  return null;
};

/**
 * Validates the model file carried by a request.
 *
 * The model is optional on every request: a product without a 3D file is
 * perfectly valid and simply keeps showing its image.
 *
 * @param {import("express").Request} req
 * @param {{ maxBytes?: number }} [options]
 * @returns {string | null}
 */
export const validateUploadedModel = (req, { maxBytes } = {}) => {
  const file = req.files?.model3d?.[0] || req.model3d;
  if (!file) return null;
  return validateModelFile(file, { maxBytes });
};

/**
 * True for an address that only exists inside the deployment itself.
 *
 * The API fetches a model URL server-side, so a URL pointing at a loopback,
 * a private network or the cloud metadata service would let the server be
 * used to probe its own network. Those hosts are never a legitimate place
 * for a product model.
 *
 * @param {string} hostname a lower-cased host name or IP literal
 * @returns {boolean}
 */
export const isPrivateHost = (hostname) => {
  const host = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");

  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") || host.endsWith(".internal")) return true;

  // IPv4 literals, including the shorthand loopback and the cloud metadata
  // address (169.254.169.254).
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const octets = v4.slice(1).map(Number);
    // An address with an octet above 255 is not a real IP; it is treated as
    // private so a malformed literal can never become an escape hatch.
    if (octets.some((part) => part > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  // IPv6 loopback, unique-local and link-local ranges.
  const v6 = host.replace(/:/g, "");
  if (host === "::1" || host === "::") return true;
  if (/^f[cd][0-9a-f]{2}/.test(v6)) return true;
  if (/^fe[89ab][0-9a-f]/.test(v6)) return true;

  return false;
};

/**
 * True when the server may relay bytes from this URL.
 *
 * The file extension is deliberately not part of this check. Cloudinary stores
 * a `raw` upload under the name Cloudinary picks, and it does not always keep
 * the extension: a valid GLB can be stored as `Products/Models/file_lgcckf`
 * with no `.glb` at the end. The bytes were already verified as glTF when the
 * admin uploaded the file, so the name says nothing about whether it is safe
 * to fetch. Only the protocol and the host matter here — this is the SSRF
 * guard used before the API follows a stored URL or a redirect.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export const isStreamableModelUrl = (value) => {
  let url;
  try {
    url = new URL(String(value ?? "").trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  return !isPrivateHost(url.hostname);
};

/**
 * True when a URL may be fetched by the server.
 *
 * Combines the protocol and extension rules with the private-address check.
 * It is used when an admin types a link by hand, where the extension is the
 * only hint that the target is a model; the streaming endpoint uses the
 * extension-free `isStreamableModelUrl` instead, because a stored file may
 * have lost its extension on the storage provider.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export const isFetchableModelUrl = (value) => {
  if (!isStreamableModelUrl(value)) return false;
  try {
    return isSupportedModelName(new URL(String(value).trim()).pathname);
  } catch {
    return false;
  }
};

/**
 * Checks a model URL that an admin typed in by hand.
 *
 * Only `http(s)` URLs are accepted, and only for the two glTF extensions —
 * a link to something else would fail in the viewer.
 *
 * @param {unknown} value
 * @returns {string | null} an error message, or null when the URL is usable
 */
export const validateModelUrl = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  let url;
  try {
    url = new URL(raw);
  } catch {
    return "Enter a valid model URL";
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return "The model URL must start with http:// or https://";
  }

  if (!isSupportedModelName(url.pathname)) {
    return "The model URL must point at a .glb or .gltf file";
  }

  if (isPrivateHost(url.hostname)) {
    return "The model URL must point at a public host";
  }

  return null;
};
