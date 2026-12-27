import { Prisma } from "../../../generated/prisma/index.js";
import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";

export const MAX_QUERY_LENGTH = 80;
export const SEARCH_SORTS = [
  "relevance",
  "newest",
  "price-asc",
  "price-desc",
  "rating",
];
export const SEARCH_CATEGORIES = ["MEN", "WOMEN", "KIDS"];

export const POPULAR_SEARCHES = [
  "white shirt",
  "black shirt",
  "hoodie",
  "summer dress",
  "kids hoodie",
  "denim",
  "linen shirt",
  "track pants",
];

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 48;

/** Trims, flattens whitespace and strips control characters from a query. */
export const normaliseQuery = (value) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);

const positiveInt = (value, fallback) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
};

const optionalPrice = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1_000_000_000) {
    return NaN;
  }
  return number;
};

/**
 * Validates every search parameter. Returns `{ value }` on success or
 * `{ error }` with a client-safe message.
 */
export const parseSearchParams = (query = {}) => {
  const rawQ = String(query.q ?? "").trim();
  const q = normaliseQuery(query.q);
  if (rawQ && !q) return { error: "Enter a valid search term" };

  let category = null;
  if (query.category !== undefined && query.category !== "") {
    category = String(query.category).toUpperCase();
    if (!SEARCH_CATEGORIES.includes(category)) {
      return { error: "Category must be MEN, WOMEN or KIDS" };
    }
  }

  const minPrice = optionalPrice(query.minPrice);
  const maxPrice = optionalPrice(query.maxPrice);
  if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) {
    return { error: "Price filters must be positive numbers" };
  }
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    return { error: "Minimum price cannot be greater than maximum price" };
  }

  let rating = null;
  if (query.rating !== undefined && query.rating !== "") {
    rating = Number(query.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { error: "Rating filter must be a whole number from 1 to 5" };
    }
  }

  const sort = query.sort ? String(query.sort) : "relevance";
  if (!SEARCH_SORTS.includes(sort)) {
    return {
      error: `Sort must be one of ${SEARCH_SORTS.join(", ")}`,
    };
  }

  return {
    value: {
      q,
      category,
      minPrice,
      maxPrice,
      rating,
      sort,
      page: positiveInt(query.page, 1),
      limit: Math.min(positiveInt(query.limit, DEFAULT_LIMIT), MAX_LIMIT),
    },
  };
};

export const parseSuggestParams = (query = {}) => {
  const rawQ = String(query.q ?? "").trim();
  const q = normaliseQuery(query.q);
  if (rawQ && !q) return { error: "Enter a valid search term" };
  return { value: { q } };
};

// `%` and `_` are wildcards inside LIKE/ILIKE. Escaping them keeps a query
// such as "50%" literal instead of turning it into a pattern.
const likeValue = (value) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const prefixValue = (value) => `${value.replace(/[\\%_]/g, "\\$&")}%`;

const ratingJoin = Prisma.sql`
  LEFT JOIN (
    SELECT "productId", AVG(rating)::float AS avg_rating, COUNT(*)::int AS review_count
    FROM "Review"
    WHERE status = 'APPROVED'
    GROUP BY "productId"
  ) rv ON rv."productId" = c.id
`;

const productColumns = Prisma.sql`
  c.id, c.name, c.price, c."discountPrice", c.description, c.image,
  c.category::text AS category, c."createdAt",
  COALESCE(rv.avg_rating, 0) AS rating,
  COALESCE(rv.review_count, 0) AS "reviewCount"
`;

const buildFilters = ({ q, category, minPrice, maxPrice, rating }) => {
  const filters = [
    Prisma.sql`(
      c."searchVector" @@ p.tsq
      OR c.name ILIKE ${likeValue(q)} ESCAPE '\\'
      OR c.description ILIKE ${likeValue(q)} ESCAPE '\\'
      OR c.name % ${q}
      OR word_similarity(${q}, c.name) >= 0.45
    )`,
    ...filterParts({ category, minPrice, maxPrice, rating }),
  ];

  return Prisma.join(filters, " AND ");
};

/** Category, price and rating filters shared by exact and fuzzy search. */
const filterParts = ({ category, minPrice, maxPrice, rating }) => {
  const filters = [];

  if (category) {
    filters.push(Prisma.sql`c.category = ${category}::"Category"`);
  }
  if (minPrice !== null) {
    filters.push(Prisma.sql`c."discountPrice" >= ${minPrice}`);
  }
  if (maxPrice !== null) {
    filters.push(Prisma.sql`c."discountPrice" <= ${maxPrice}`);
  }
  if (rating !== null) {
    filters.push(Prisma.sql`COALESCE(rv.avg_rating, 0) >= ${rating}`);
  }

  return filters;
};

/**
 * Words worth fuzzy matching. Very short words are skipped, and long words
 * get a little more room because a single typo is proportionally smaller.
 */
export const queryTokens = (q) =>
  String(q || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3)
    .slice(0, 5)
    .map((token) => ({ token, maxDistance: token.length <= 4 ? 1 : 2 }));

const fuzzyTokenCondition = (q) => {
  const tokens = queryTokens(q);
  if (!tokens.length) return null;

  const clauses = tokens.map(
    ({ token, maxDistance }) => Prisma.sql`
      EXISTS (
        SELECT 1
        FROM regexp_split_to_table(lower(c.name), '[^a-z0-9]+') AS word
        WHERE length(word) >= 3
          AND levenshtein(word, ${token}) <= ${maxDistance}
      )
    `,
  );

  return Prisma.join(clauses, " AND ");
};

const buildFuzzyFilters = (params, condition) =>
  Prisma.join(
    [condition, ...filterParts(params)],
    " AND ",
  );

const runSearch = async ({ where, orderBy, q, limit, offset }) => {
  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw(Prisma.sql`
      WITH p AS (SELECT websearch_to_tsquery('english', ${q}) AS tsq)
      SELECT ${productColumns}
      FROM "Clothes" c
      CROSS JOIN p
      ${ratingJoin}
      WHERE ${where}
      ORDER BY ${orderBy}
      LIMIT ${limit} OFFSET ${offset}
    `),
    prisma.$queryRaw(Prisma.sql`
      WITH p AS (SELECT websearch_to_tsquery('english', ${q}) AS tsq)
      SELECT COUNT(*)::int AS count
      FROM "Clothes" c
      CROSS JOIN p
      ${ratingJoin}
      WHERE ${where}
    `),
  ]);

  return { rows, total: Number(countRows?.[0]?.count ?? 0) };
};

const orderFragment = ({ sort, q }) => {
  if (sort === "newest") return Prisma.sql`c."createdAt" DESC`;
  if (sort === "price-asc") {
    return Prisma.sql`c."discountPrice" ASC, c."createdAt" DESC`;
  }
  if (sort === "price-desc") {
    return Prisma.sql`c."discountPrice" DESC, c."createdAt" DESC`;
  }
  if (sort === "rating") {
    return Prisma.sql`
      COALESCE(rv.avg_rating, 0) DESC,
      COALESCE(rv.review_count, 0) DESC,
      c."createdAt" DESC
    `;
  }
  return Prisma.sql`
    CASE WHEN c."searchVector" @@ p.tsq THEN 0 ELSE 1 END,
    ts_rank(c."searchVector", p.tsq) DESC,
    GREATEST(similarity(c.name, ${q}), word_similarity(${q}, c.name)) DESC,
    c."createdAt" DESC
  `;
};

/**
 * Alternative keywords shown beside the results. Categories come from what
 * actually matched, then popular terms fill the rest.
 */
export const relatedSearches = (q, rows = [], limit = 6) => {
  const term = String(q || "").toLowerCase();
  const seen = new Set();
  const out = [];

  const push = (value) => {
    const label = String(value || "").trim();
    const key = label.toLowerCase();
    if (!label || key === term || seen.has(key) || out.length >= limit) return;
    seen.add(key);
    out.push(label);
  };

  const categories = [
    ...new Set(
      rows
        .map((row) => String(row.category || "").toLowerCase())
        .filter(Boolean),
    ),
  ];
  categories.forEach(push);
  POPULAR_SEARCHES.forEach(push);

  return out;
};

/**
 * Builds human search suggestions from catalogue names plus the curated
 * popular list. Whole product names are intentionally not suggested — short
 * tokens and phrases make better search terms.
 */
export const suggestionTerms = (q, names = [], limit = 5) => {
  const term = String(q || "").trim().toLowerCase();
  const seen = new Set();
  const out = [];

  const push = (value) => {
    const label = String(value || "").trim();
    const key = label.toLowerCase();
    if (!label || label.length > 40 || key === term || seen.has(key)) return;
    if (out.length >= limit) return;
    seen.add(key);
    out.push(label);
  };

  if (!term) {
    POPULAR_SEARCHES.forEach(push);
    return out;
  }

  for (const name of names) {
    for (const token of String(name || "").split(/[^a-z0-9]+/i)) {
      if (token.length > 2 && token.toLowerCase().startsWith(term)) {
        push(token.toLowerCase());
      }
    }
  }

  for (const suggestion of POPULAR_SEARCHES) {
    if (suggestion.toLowerCase().includes(term)) push(suggestion);
  }

  return out;
};

const findDidYouMean = async (q) => {
  try {
    const rows = await prisma.$queryRaw(Prisma.sql`
      SELECT name
      FROM "Clothes"
      WHERE word_similarity(${q}, name) >= 0.2
         OR similarity(name, ${q}) >= 0.15
      ORDER BY GREATEST(word_similarity(${q}, name), similarity(name, ${q})) DESC
      LIMIT 1
    `);
    return rows?.[0]?.name || null;
  } catch {
    return null;
  }
};

export const searchProducts = async (req, res) => {
  try {
    const parsed = parseSearchParams(req.query);
    if (parsed.error) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    const params = parsed.value;
    const { q } = params;

    if (!q) {
      return res.status(200).json({
        success: true,
        query: "",
        data: [],
        pagination: { page: 1, limit: params.limit, total: 0, hasMore: false },
        related: POPULAR_SEARCHES.slice(0, 6),
        didYouMean: null,
        tookMs: 0,
      });
    }

    const started = Date.now();
    const offset = (params.page - 1) * params.limit;

    let result = await runSearch({
      where: buildFilters(params),
      orderBy: orderFragment(params),
      q,
      limit: params.limit,
      offset,
    });

    // Exact + trigram search found nothing. Fall back to edit distance so a
    // transposed letter ("shrit") still finds "shirt".
    let fuzzy = false;
    if (result.total === 0) {
      const condition = fuzzyTokenCondition(q);
      if (condition) {
        result = await runSearch({
          where: buildFuzzyFilters(params, condition),
          orderBy: Prisma.sql`
            GREATEST(
              similarity(c.name, ${q}),
              word_similarity(${q}, c.name)
            ) DESC,
            c."createdAt" DESC
          `,
          q,
          limit: params.limit,
          offset,
        });
        fuzzy = result.total > 0;
      }
    }

    const didYouMean = result.total === 0 ? await findDidYouMean(q) : null;

    res.status(200).json({
      success: true,
      query: q,
      data: result.rows,
      pagination: {
        page: params.page,
        limit: params.limit,
        total: result.total,
        hasMore: params.page * params.limit < result.total,
      },
      related: relatedSearches(q, result.rows),
      didYouMean,
      fuzzy,
      tookMs: Date.now() - started,
    });
  } catch (error) {
    return sendServerError(res, error, "Search is unavailable right now");
  }
};

const fuzzySuggestionProducts = async (q) => {
  const condition = fuzzyTokenCondition(q);
  if (!condition) return [];
  return prisma.$queryRaw(Prisma.sql`
    SELECT
      c.id, c.name, c.image, c.price, c."discountPrice",
      c.category::text AS category
    FROM "Clothes" c
    WHERE ${condition}
    ORDER BY
      GREATEST(similarity(c.name, ${q}), word_similarity(${q}, c.name)) DESC,
      c.name ASC
    LIMIT 6
  `);
};

export const searchSuggestions = async (req, res) => {
  try {
    const parsed = parseSuggestParams(req.query);
    if (parsed.error) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    const { q } = parsed.value;
    if (!q) {
      return res.status(200).json({
        success: true,
        query: "",
        products: [],
        suggestions: POPULAR_SEARCHES.slice(0, 6),
      });
    }

    const [products, names] = await Promise.all([
      prisma.$queryRaw(Prisma.sql`
        WITH p AS (SELECT websearch_to_tsquery('english', ${q}) AS tsq)
        SELECT
          c.id, c.name, c.image, c.price, c."discountPrice",
          c.category::text AS category
        FROM "Clothes" c
        CROSS JOIN p
        WHERE (
          c."searchVector" @@ p.tsq
          OR c.name ILIKE ${prefixValue(q)} ESCAPE '\\'
          OR c.name ILIKE ${likeValue(q)} ESCAPE '\\'
          OR c.name % ${q}
          OR word_similarity(${q}, c.name) >= 0.4
        )
        ORDER BY
          (c.name ILIKE ${prefixValue(q)} ESCAPE '\\') DESC,
          CASE WHEN c."searchVector" @@ p.tsq THEN 0 ELSE 1 END,
          GREATEST(similarity(c.name, ${q}), word_similarity(${q}, c.name)) DESC,
          c.name ASC
        LIMIT 6
      `),
      prisma.$queryRaw(Prisma.sql`
        SELECT name FROM "Clothes" ORDER BY "createdAt" DESC LIMIT 120
      `),
    ]);

    const matches = products.length
      ? products
      : await fuzzySuggestionProducts(q);

    res.status(200).json({
      success: true,
      query: q,
      products: matches,
      suggestions: suggestionTerms(
        q,
        names.map((row) => row.name),
      ),
    });
  } catch (error) {
    return sendServerError(res, error, "Suggestions are unavailable right now");
  }
};
