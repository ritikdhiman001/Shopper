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

  return null;
};
