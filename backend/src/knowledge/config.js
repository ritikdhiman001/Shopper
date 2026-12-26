import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * The static knowledge base lives in `backend/knowledge-base`. It is plain
 * Markdown on disk — no database, no product or order data — so it can be
 * reviewed, versioned and edited like documentation.
 */
export const DEFAULT_KNOWLEDGE_DIR = path.resolve(
  here,
  "../../knowledge-base",
);

/** Resolved lazily so tests can point it at a temporary directory. */
export const getKnowledgeDir = () =>
  path.resolve(process.env.KNOWLEDGE_BASE_DIR || DEFAULT_KNOWLEDGE_DIR);

/**
 * Document ids are also file names, so they are intentionally strict:
 * lowercase letters, digits and inner hyphens, capped at 64 characters.
 * This rejects path separators, dots, whitespace and NUL bytes outright.
 */
export const DOC_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

/** A single document may not exceed 200 KB of Markdown. */
export const MAX_DOCUMENT_BYTES = 200_000;

export const MAX_TITLE_LENGTH = 160;
export const MAX_SUMMARY_LENGTH = 400;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 32;

export const normaliseDocumentId = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
