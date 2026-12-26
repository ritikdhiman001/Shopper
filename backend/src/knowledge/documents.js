import { promises as fs } from "node:fs";
import path from "node:path";
import {
  DOC_ID_PATTERN,
  MAX_DOCUMENT_BYTES,
  MAX_SUMMARY_LENGTH,
  MAX_TAGS,
  MAX_TAG_LENGTH,
  MAX_TITLE_LENGTH,
  getKnowledgeDir,
  normaliseDocumentId,
} from "./config.js";

/**
 * Raised for every expected knowledge-base failure. The controller maps
 * `status` straight onto the HTTP response, so callers never see a stack
 * trace or a filesystem path.
 */
export class KnowledgeError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "KnowledgeError";
    this.status = status;
  }
}

const toText = (value) => String(value ?? "").trim();

/** Customer-visible knowledge is public; admin notes are scoped to admins. */
export const KNOWLEDGE_SCOPES = ["public", "admin"];
export const DEFAULT_SCOPE = "public";

/** Coerces an unknown scope to a valid one, defaulting to public. */
export const normaliseScope = (value) => {
  const scope = toText(value).toLowerCase();
  return scope === "admin" ? "admin" : DEFAULT_SCOPE;
};

const stripNewlines = (value) => toText(value).replace(/[\r\n]+/g, " ");

const parseTags = (value) => {
  if (Array.isArray(value)) return value;
  const raw = toText(value);
  if (!raw) return [];
  const inner = raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw;
  return inner
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
};

/**
 * Parses the small YAML-ish frontmatter used by the knowledge files. Only the
 * four fields the app understands are read; anything else is ignored, so a
 * document can still be read if extra metadata is added by hand.
 */
export const parseFrontMatter = (raw) => {
  const text = String(raw ?? "");
  if (!text.startsWith("---")) {
    return { meta: {}, content: text.trim() };
  }

  const end = text.indexOf("\n---", 3);
  if (end === -1) {
    return { meta: {}, content: text.trim() };
  }

  const lines = text.slice(3, end).split("\n");
  const meta = {};
  for (const line of lines) {
    const match = /^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, key, value] = match;
    if (key === "tags") {
      meta.tags = parseTags(value);
    } else {
      meta[key] = value.replace(/^["']|["']$/g, "").trim();
    }
  }

  const content = text
    .slice(end + 4)
    .replace(/^\r?\n/, "")
    .trim();

  return { meta, content };
};

const serialiseDocument = ({ title, summary, tags, scope, updated }, content) => {
  const lines = ["---", `title: ${title}`];
  if (summary) lines.push(`summary: ${summary}`);
  if (tags.length) lines.push(`tags: [${tags.join(", ")}]`);
  if (scope && scope !== DEFAULT_SCOPE) lines.push(`scope: ${scope}`);
  lines.push(`updated: ${updated || new Date().toISOString().slice(0, 10)}`);
  lines.push("---", "");
  return `${lines.join("\n")}\n${content.trim()}\n`;
};

const assertDocumentId = (value) => {
  const id = normaliseDocumentId(value);
  if (!DOC_ID_PATTERN.test(id)) {
    throw new KnowledgeError(
      "Document id must use lowercase letters, numbers and hyphens",
      400,
    );
  }
  return id;
};

/**
 * Resolves `<root>/<id>.md` and proves it stays inside the knowledge
 * directory. The id pattern already forbids separators; this is a second,
 * independent check against traversal and encoded separators.
 */
const resolveDocumentPath = (root, value) => {
  const id = assertDocumentId(value);
  const rootPath = path.resolve(root);
  const target = path.resolve(rootPath, `${id}.md`);
  if (!target.startsWith(rootPath + path.sep)) {
    throw new KnowledgeError("Invalid knowledge document reference", 400);
  }
  return { id, target, rootPath };
};

const assertInsideRoot = (rootPath, target) => {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(rootPath + path.sep)) {
    throw new KnowledgeError("Invalid knowledge document reference", 400);
  }
  return resolved;
};

const rejectSymlink = async (target) => {
  let stat;
  try {
    stat = await fs.lstat(target);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new KnowledgeError("Knowledge document not found", 404);
    }
    throw error;
  }
  if (stat.isSymbolicLink()) {
    throw new KnowledgeError("Knowledge documents must be regular files", 400);
  }
  if (!stat.isFile()) {
    throw new KnowledgeError("Knowledge document not found", 404);
  }
  return stat;
};

const validateTag = (tag) => {
  const value = stripNewlines(tag).toLowerCase();
  if (!value || value.length > MAX_TAG_LENGTH) {
    throw new KnowledgeError(
      `Tags must be 1–${MAX_TAG_LENGTH} characters long`,
      400,
    );
  }
  if (!/^[a-z0-9][a-z0-9 _+-]*$/.test(value)) {
    throw new KnowledgeError("Tags may only contain letters, numbers, spaces and - _ +", 400);
  }
  return value;
};

const validatePayload = ({ title, summary, tags, content, scope }) => {
  const cleanTitle = stripNewlines(title);
  if (!cleanTitle) {
    throw new KnowledgeError("Title is required", 400);
  }
  if (cleanTitle.length > MAX_TITLE_LENGTH) {
    throw new KnowledgeError(
      `Title must be at most ${MAX_TITLE_LENGTH} characters`,
      400,
    );
  }

  const cleanSummary = stripNewlines(summary);
  if (cleanSummary.length > MAX_SUMMARY_LENGTH) {
    throw new KnowledgeError(
      `Summary must be at most ${MAX_SUMMARY_LENGTH} characters`,
      400,
    );
  }

  if (typeof content !== "string" || !content.trim()) {
    throw new KnowledgeError("Content is required", 400);
  }
  if (content.includes("\u0000")) {
    throw new KnowledgeError("Content contains invalid characters", 400);
  }
  if (Buffer.byteLength(content, "utf8") > MAX_DOCUMENT_BYTES) {
    throw new KnowledgeError(
      `Content must be at most ${MAX_DOCUMENT_BYTES} bytes`,
      413,
    );
  }

  const cleanTags = parseTags(tags).map(validateTag);
  if (cleanTags.length > MAX_TAGS) {
    throw new KnowledgeError(`At most ${MAX_TAGS} tags are allowed`, 400);
  }

  return {
    title: cleanTitle,
    summary: cleanSummary,
    tags: [...new Set(cleanTags)],
    scope: normaliseScope(scope),
    content,
  };
};

/** Turns a title into a safe document id. */
export const slugifyTitle = (value) =>
  normaliseDocumentId(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");

/**
 * Reads every document for the index. Symlinks, hidden files and anything
 * that is not a valid Markdown document are skipped rather than followed.
 */
export const readAllDocuments = async (root = getKnowledgeDir()) => {
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }

  const documents = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const id = entry.name.slice(0, -3);
    if (!DOC_ID_PATTERN.test(id)) continue;

    const rootPath = path.resolve(root);
    const target = assertInsideRoot(rootPath, path.join(rootPath, entry.name));
    // Dirent.isFile() is true for symlinks to files; confirm with lstat.
    let stat;
    try {
      stat = await fs.lstat(target);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.isSymbolicLink()) continue;
    if (stat.size > MAX_DOCUMENT_BYTES) continue;

    const raw = await fs.readFile(target, "utf8");
    const { meta, content } = parseFrontMatter(raw);
    documents.push({
      id,
      title: meta.title || id,
      summary: meta.summary || "",
      tags: parseTags(meta.tags),
      scope: normaliseScope(meta.scope),
      updated: meta.updated || null,
      content,
      bytes: stat.size,
      modifiedAt: stat.mtimeMs,
    });
  }

  return documents.sort((a, b) => a.id.localeCompare(b.id));
};

/** Metadata only — used by the admin listing. */
export const listDocuments = async (root = getKnowledgeDir()) => {
  const documents = await readAllDocuments(root);
  return documents.map(({ content, ...meta }) => ({
    ...meta,
    sections: (content.match(/^##\s+/gm) || []).length,
  }));
};

export const readDocument = async (value, root = getKnowledgeDir()) => {
  const { id, target, rootPath } = resolveDocumentPath(root, value);
  assertInsideRoot(rootPath, target);
  const stat = await rejectSymlink(target);
  if (stat.size > MAX_DOCUMENT_BYTES) {
    throw new KnowledgeError("Knowledge document is too large", 413);
  }
  const raw = await fs.readFile(target, "utf8");
  const { meta, content } = parseFrontMatter(raw);
  return {
    id,
    title: meta.title || id,
    summary: meta.summary || "",
    tags: parseTags(meta.tags),
    scope: normaliseScope(meta.scope),
    updated: meta.updated || null,
    content,
    bytes: stat.size,
    modifiedAt: stat.mtimeMs,
  };
};

export const documentExists = async (value, root = getKnowledgeDir()) => {
  const { target } = resolveDocumentPath(root, value);
  try {
    const stat = await fs.lstat(target);
    return stat.isFile();
  } catch {
    return false;
  }
};

/**
 * Creates a document. `wx` makes the create atomic from the caller's point of
 * view: two concurrent creates with the same id cannot both succeed.
 */
export const createDocument = async (payload = {}, root = getKnowledgeDir()) => {
  const id = payload.id
    ? assertDocumentId(payload.id)
    : slugifyTitle(payload.title);

  if (!id) {
    throw new KnowledgeError(
      "Document id must use lowercase letters, numbers and hyphens",
      400,
    );
  }

  const clean = validatePayload(payload);
  const { target, rootPath } = resolveDocumentPath(root, id);
  const body = serialiseDocument(clean, clean.content);

  await fs.mkdir(rootPath, { recursive: true });

  let handle;
  try {
    handle = await fs.open(target, "wx");
    await handle.writeFile(body, "utf8");
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new KnowledgeError("A knowledge document with that id already exists", 409);
    }
    if (error.code === "EROFS" || error.code === "EACCES" || error.code === "EPERM") {
      throw new KnowledgeError("The knowledge base is read-only on this deployment", 503);
    }
    throw error;
  } finally {
    await handle?.close();
  }

  return readDocument(id, rootPath);
};

/** Updates a document in place using a temp file + rename for atomicity. */
export const updateDocument = async (
  value,
  payload = {},
  root = getKnowledgeDir(),
) => {
  const existing = await readDocument(value, root);
  const clean = validatePayload({
    title: payload.title ?? existing.title,
    summary: payload.summary ?? existing.summary,
    tags: payload.tags ?? existing.tags,
    scope: payload.scope ?? existing.scope,
    content: payload.content ?? existing.content,
  });

  const updated = payload.updated || new Date().toISOString().slice(0, 10);
  const body = serialiseDocument({ ...clean, updated }, clean.content);
  const { target, rootPath } = resolveDocumentPath(root, existing.id);
  const temp = path.join(rootPath, `.${existing.id}.tmp`);

  try {
    await fs.writeFile(temp, body, "utf8");
    await fs.rename(temp, target);
  } catch (error) {
    await fs.rm(temp, { force: true }).catch(() => {});
    if (error.code === "EROFS" || error.code === "EACCES" || error.code === "EPERM") {
      throw new KnowledgeError("The knowledge base is read-only on this deployment", 503);
    }
    throw error;
  }

  return readDocument(existing.id, rootPath);
};

export const deleteDocument = async (value, root = getKnowledgeDir()) => {
  const { id, target } = resolveDocumentPath(root, value);
  await rejectSymlink(target);
  try {
    await fs.unlink(target);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new KnowledgeError("Knowledge document not found", 404);
    }
    if (error.code === "EROFS" || error.code === "EACCES" || error.code === "EPERM") {
      throw new KnowledgeError("The knowledge base is read-only on this deployment", 503);
    }
    throw error;
  }
  return { id };
};
