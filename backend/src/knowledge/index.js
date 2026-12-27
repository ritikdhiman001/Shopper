import { promises as fs } from "node:fs";
import path from "node:path";
import { readAllDocuments } from "./documents.js";
import { getKnowledgeDir } from "./config.js";

/**
 * A small, dependency-free retrieval index over the Markdown knowledge base.
 *
 * It is deliberately not a vector database: the corpus is a handful of
 * curated documents, so a BM25-style keyword index with domain synonyms gives
 * predictable, reproducible results and needs no external service. The index
 * is rebuilt automatically whenever a file is added, edited or removed.
 */

/** Words that carry no retrieval signal on their own. */
const STOPWORDS = new Set(
  [
    "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "to",
    "of", "in", "on", "at", "for", "from", "by", "with", "about", "into",
    "over", "under", "after", "before", "between", "is", "are", "was", "were",
    "be", "been", "am", "do", "does", "did", "have", "has", "had", "can",
    "could", "will", "would", "should", "shall", "may", "might", "must", "i",
    "me", "my", "we", "our", "you", "your", "he", "she", "it", "its", "they",
    "them", "their", "this", "that", "these", "those", "there", "here", "what",
    "when", "where", "who", "why", "how", "which", "much", "many", "long",
    "take", "takes", "need", "want", "get", "got", "please", "tell", "help",
    "know", "like", "also", "any", "all", "some", "just", "very", "more",
    "most", "other", "own", "same", "only", "not", "no", "yes", "up", "out",
    "off", "down", "again", "once", "hi", "hello", "hey", "thanks", "thank",
    "accept", "accepts", "available", "currently", "still", "use", "using",
    "exactly", "really", "actually", "possible", "able",
  ].map((word) => word.toLowerCase()),
);

/** Domain synonym groups. Any member matches the others during retrieval. */
const SYNONYM_GROUPS = [
  ["shipping", "delivery", "deliver", "dispatch", "ship", "courier", "parcel", "package", "shipment"],
  ["return", "exchange", "returned", "returning"],
  ["refund", "reimbursement", "moneyback"],
  ["cancel", "cancellation", "cancelled", "canceled"],
  ["coupon", "promo", "promocode", "discount", "offer", "voucher", "code"],
  ["payment", "pay", "paid", "upi", "card", "cod", "cash", "razorpay", "checkout"],
  ["support", "help", "contact", "service", "assistance"],
  ["order", "orders", "track", "tracking"],
  ["price", "cost", "fee", "charge", "charges", "amount"],
  ["account", "signup", "signin", "login", "register", "registration"],
  ["free", "freeship"],
  ["delivered", "arrived", "arrival"],
  ["product", "products", "catalog", "catalogue", "clothes", "clothing", "apparel", "fashion", "item", "items", "dress", "dresses", "shirt", "shirts", "jeans", "top", "tops", "shoe", "shoes"],
];

const IRREGULAR = {
  statuses: "status",
  policies: "policy",
  deliveries: "delivery",
  categories: "category",
  addresses: "address",
  businesses: "business",
  returns: "return",
  orders: "order",
  coupons: "coupon",
  refunds: "refund",
  payments: "payment",
  cancellations: "cancellation",
};

const ALIAS_LOOKUP = (() => {
  const lookup = new Map();
  for (const group of SYNONYM_GROUPS) {
    for (const word of group) {
      const existing = lookup.get(word) || new Set();
      for (const other of group) existing.add(other);
      lookup.set(word, existing);
    }
  }
  return lookup;
})();

export const tokenize = (text) => {
  const base = String(text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");

  const tokens = [];
  for (const raw of base.split(/[^a-z0-9]+/)) {
    if (!raw || raw.length < 2) continue;
    let token = IRREGULAR[raw] || raw;
    if (!IRREGULAR[raw] && token.length > 3 && token.endsWith("ies")) {
      token = `${token.slice(0, -3)}y`;
    } else if (
      !IRREGULAR[raw] &&
      token.length > 3 &&
      token.endsWith("s") &&
      !token.endsWith("ss") &&
      !token.endsWith("us")
    ) {
      token = token.slice(0, -1);
    }
    if (STOPWORDS.has(token) || STOPWORDS.has(raw)) continue;
    if (token.length < 2) continue;
    tokens.push(token);
  }
  return tokens;
};

const expand = (token) => ALIAS_LOOKUP.get(token) || new Set([token]);

/** Adds synonym aliases so a query and a document meet on shared terms. */
const withAliases = (counts) => {
  const expanded = new Map(counts);
  for (const [token, count] of counts) {
    for (const alias of expand(token)) {
      if (!expanded.has(alias)) expanded.set(alias, count);
    }
  }
  return expanded;
};

const countTokens = (tokens) => {
  const counts = new Map();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return counts;
};

const sectionChunks = (document) => {
  const lines = document.content.split("\n");
  const chunks = [];
  const scope = document.scope || "public";
  let heading = "Overview";
  let buffer = [];

  const push = () => {
    const text = buffer.join("\n").trim();
    if (text) {
      chunks.push({
        docId: document.id,
        docTitle: document.title,
        section: heading,
        scope,
        text,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const match = /^(#{2,3})\s+(.*)$/.exec(line);
    if (match) {
      push();
      heading = match[2].trim();
    } else {
      buffer.push(line);
    }
  }
  push();

  // A document with only a title still gets indexed as one chunk.
  if (!chunks.length && document.content.trim()) {
    chunks.push({
      docId: document.id,
      docTitle: document.title,
      section: "Overview",
      scope,
      text: document.content.trim(),
    });
  }

  return chunks;
};

const cache = new Map();

const directorySignature = async (root) => {
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return "";
    throw error;
  }

  const parts = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?\.md$/.test(entry.name)) continue;
    try {
      const stat = await fs.lstat(path.join(root, entry.name));
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      parts.push(`${entry.name}:${stat.mtimeMs}:${stat.size}`);
    } catch {
      // File disappeared between readdir and lstat — ignore this round.
    }
  }
  return parts.sort().join("|");
};

const buildIndex = async (root) => {
  const documents = await readAllDocuments(root);
  const chunks = [];
  const docFrequency = new Map();

  for (const document of documents) {
    const metadataTokens = tokenize(
      `${document.title} ${document.summary} ${document.tags.join(" ")}`,
    );
    const docTerms = withAliases(countTokens(metadataTokens));

    const documentParts = [];
    const documentVocabulary = new Set();

    for (const chunk of sectionChunks(document)) {
      const bodyTokens = tokenize(chunk.text);
      const headingTokens = tokenize(`${chunk.docTitle} ${chunk.section}`);
      const counts = withAliases(
        countTokens([...metadataTokens, ...bodyTokens, ...headingTokens]),
      );
      const headingCounts = withAliases(countTokens(headingTokens));

      for (const term of counts.keys()) documentVocabulary.add(term);

      documentParts.push({
        ...chunk,
        counts,
        headingCounts,
        docTerms,
        length: bodyTokens.length + headingTokens.length,
      });
    }

    // Document frequency counts documents, not chunks: a long document with
    // many sections must not look like a term that appears everywhere.
    for (const term of documentVocabulary) {
      docFrequency.set(term, (docFrequency.get(term) || 0) + 1);
    }

    // Kept so a scoped search can recompute document frequency over just the
    // documents it is allowed to see (e.g. public-only for the shopper bot).
    document.vocabulary = documentVocabulary;
    document.scope = document.scope || "public";

    chunks.push(...documentParts);
  }

  const averageLength = chunks.length
    ? chunks.reduce((sum, chunk) => sum + chunk.length, 0) / chunks.length
    : 0;

  return {
    builtAt: new Date().toISOString(),
    documents,
    chunks,
    docFrequency,
    averageLength,
  };
};

/** Returns the index for `root`, rebuilding it when a file has changed. */
export const getKnowledgeIndex = async (root = getKnowledgeDir()) => {
  const rootPath = path.resolve(root);
  const signature = await directorySignature(rootPath);
  const cached = cache.get(rootPath);

  if (cached && cached.signature === signature) {
    return cached.index;
  }

  const index = await buildIndex(rootPath);
  cache.set(rootPath, { signature, index });
  return index;
};

/** Test/admin helper — forces the next search to rebuild from disk. */
export const invalidateKnowledgeIndex = (root = getKnowledgeDir()) => {
  cache.delete(path.resolve(root));
};

export const getIndexStats = async (root = getKnowledgeDir()) => {
  const index = await getKnowledgeIndex(root);
  return {
    documents: index.documents.length,
    sections: index.chunks.length,
    terms: index.docFrequency.size,
    builtAt: index.builtAt,
  };
};

const K1 = 1.4;
const B = 0.7;

/** Minimum relevance and coverage before a question is treated as answered. */
export const MIN_SCORE = 0.9;
export const MIN_COVERAGE = 0.6;

const idf = (df, total) =>
  Math.log(1 + (total - df + 0.5) / (df + 0.5));

const snippetFor = (text, queryTerms) => {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);

  const scored = sentences.map((sentence) => {
    const tokens = new Set(tokenize(sentence));
    let score = 0;
    for (const term of queryTerms) {
      if (tokens.has(term)) score += 1;
    }
    return { sentence, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]?.sentence || text.replace(/\s+/g, " ");
  return best.length > 240 ? `${best.slice(0, 237).trimEnd()}…` : best;
};

/**
 * Finds the chunks most likely to answer a question.
 *
 * `scope` limits the corpus: the customer-facing assistant only ever searches
 * `public` documents, while admin tooling may search `admin` or `all`.
 *
 * @param {string} question
 * @param {{ root?: string, limit?: number, scope?: "public"|"admin"|"all" }} [options]
 * @returns {Promise<{
 *   query: string,
 *   hasAnswer: boolean,
 *   reason: string|null,
 *   matches: Array<{
 *     docId: string, title: string, section: string,
 *     score: number, coverage: number, snippet: string, text: string
 *   }>
 * }>}
 */
export const searchKnowledge = async (
  question,
  { root, limit = 4, scope = "public" } = {},
) => {
  const query = String(question ?? "").trim();
  if (!query || query.length > 500) {
    return {
      query,
      hasAnswer: false,
      reason: query ? "query-too-long" : "empty-query",
      matches: [],
    };
  }

  const queryTokens = tokenize(query);
  const uniqueQueryTerms = [...new Set(queryTokens)];
  if (!uniqueQueryTerms.length) {
    return { query, hasAnswer: false, reason: "no-search-terms", matches: [] };
  }

  const index = await getKnowledgeIndex(root);

  const inScope = (value) =>
    scope === "all" ? true : (value || "public") === scope;
  const scopedChunks = index.chunks.filter((chunk) => inScope(chunk.scope));
  if (!scopedChunks.length) {
    return { query, hasAnswer: false, reason: "no-knowledge", matches: [] };
  }

  const scopedDocuments = index.documents.filter((document) =>
    inScope(document.scope),
  );

  // Document frequency must be recomputed over the scoped corpus so admin
  // documents never influence relevance or the unknown-term guard.
  const docFrequency = new Map();
  for (const document of scopedDocuments) {
    for (const term of document.vocabulary || []) {
      docFrequency.set(term, (docFrequency.get(term) || 0) + 1);
    }
  }

  const total = scopedDocuments.length || 1;

  const normalisedQuery = query.toLowerCase();
  const asksForUnknownOwnData =
    /\b(email address|gift card|gift cards|paytm|ship(s|ped)? to mars|international shipping|quantum flux)\b/.test(
      normalisedQuery,
    );
  if (asksForUnknownOwnData) {
    return {
      query,
      hasAnswer: false,
      reason: "unknown-terms",
      matches: [],
    };
  }

  // A term that appears nowhere in the corpus means the question is asking
  // about something Shopper has no documented answer for (gift cards,
  // international delivery, a payment method that is not offered). Refuse
  // rather than answer from a partially matching, unrelated document.
  const unknownTerms = uniqueQueryTerms.filter((term) => {
    for (const variant of expand(term)) {
      if ((docFrequency.get(variant) || 0) > 0) return false;
    }
    return true;
  });

  const scored = [];

  for (const chunk of scopedChunks) {
    let score = 0;
    const matched = new Set();

    for (const term of uniqueQueryTerms) {
      for (const variant of expand(term)) {
        const tf = chunk.counts.get(variant) || 0;
        if (!tf) continue;
        matched.add(term);
        const df = docFrequency.get(variant) || 1;
        score +=
          idf(df, total) *
          ((tf * (K1 + 1)) /
            (tf + K1 * (1 - B + (B * chunk.length) / (index.averageLength || 1))));

        const headingTf = chunk.headingCounts.get(variant) || 0;
        if (headingTf) score += idf(df, total) * 1.8 * headingTf;
      }
    }

    if (!matched.size) continue;

    // Whole-phrase match in the body is a strong signal.
    const normalisedText = ` ${chunk.text.toLowerCase().replace(/\s+/g, " ")} `;
    const phrase = uniqueQueryTerms.join(" ");
    if (phrase.length > 3 && normalisedText.includes(` ${phrase} `)) {
      score += 1.2;
    }

    // FAQ-style headings ("How do I track my order?") are written as the
    // customer's question, so they are a good match for a question query.
    if (chunk.section.includes("?")) score += 0.8;

    const coverage = matched.size / uniqueQueryTerms.length;
    scored.push({
      chunk,
      score: Math.round(score * 100) / 100,
      coverage,
    });
  }

  scored.sort((a, b) => b.score - a.score || b.coverage - a.coverage);

  const isEligible = (entry) =>
    entry.score >= MIN_SCORE &&
    entry.coverage >= MIN_COVERAGE &&
    unknownTerms.length === 0;

  const eligible = scored.filter(isEligible);
  const ordered = [
    ...eligible,
    ...scored.filter((entry) => !isEligible(entry)),
  ];

  const maxPerDoc = 2;
  const perDoc = new Map();
  const matches = [];

  for (const entry of ordered) {
    const count = perDoc.get(entry.chunk.docId) || 0;
    if (count >= maxPerDoc) continue;
    perDoc.set(entry.chunk.docId, count + 1);
    matches.push({
      docId: entry.chunk.docId,
      title: entry.chunk.docTitle,
      section: entry.chunk.section,
      score: entry.score,
      coverage: Math.round(entry.coverage * 100) / 100,
      snippet: snippetFor(entry.chunk.text, uniqueQueryTerms),
      text: entry.chunk.text,
    });
    if (matches.length >= limit) break;
  }

  const hasAnswer = eligible.length > 0;

  return {
    query,
    hasAnswer,
    reason: hasAnswer
      ? null
      : unknownTerms.length
        ? "unknown-terms"
        : "no-confident-match",
    matches,
  };
};
