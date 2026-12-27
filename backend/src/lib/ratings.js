import prisma from "../../PrismaClient.js";

export const EMPTY_SUMMARY = Object.freeze({
  rating: 0,
  reviewCount: 0,
  distribution: Object.freeze({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }),
});

/**
 * Turns a list of `{ rating }` rows into the shape the storefront renders.
 * Only whole stars between 1 and 5 are counted, so bad data can never skew
 * the average.
 */
export const summariseRatings = (rows = []) => {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;

  for (const row of rows) {
    const rating = Number(row?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) continue;
    distribution[rating] += 1;
    count += 1;
    sum += rating;
  }

  return {
    rating: count ? Math.round((sum / count) * 10) / 10 : 0,
    reviewCount: count,
    distribution,
  };
};

/**
 * Approved rating summaries keyed by product id.
 *
 * Rating decoration must never take the catalogue down: if the review table
 * is not available yet (a deployment that has not run the migration) the
 * products are simply returned without ratings.
 */
export const ratingSummariesFor = async (productIds = []) => {
  const ids = [...new Set(productIds.filter(Boolean).map(String))];
  const summaries = new Map(ids.map((id) => [id, { ...EMPTY_SUMMARY, distribution: { ...EMPTY_SUMMARY.distribution } }]));

  if (!ids.length || !prisma.review) return summaries;

  let rows = [];
  try {
    rows = await prisma.review.findMany({
      where: { productId: { in: ids }, status: "APPROVED" },
      select: { productId: true, rating: true },
    });
  } catch (error) {
    console.error("[ratings] could not load review summaries:", error.message);
    return summaries;
  }

  const grouped = new Map(ids.map((id) => [id, []]));
  for (const row of rows) {
    grouped.get(String(row.productId))?.push(row);
  }
  for (const [id, productRows] of grouped) {
    summaries.set(id, summariseRatings(productRows));
  }

  return summaries;
};

/** Adds `rating` and `reviewCount` to a single product object. */
export const withRating = async (product) => {
  if (!product) return product;
  const summaries = await ratingSummariesFor([product.id]);
  const summary = summaries.get(String(product.id)) || EMPTY_SUMMARY;
  return {
    ...product,
    rating: summary.rating,
    reviewCount: summary.reviewCount,
  };
};

/** Adds `rating` and `reviewCount` to every product in a list. */
export const withRatings = async (products = []) => {
  if (!products.length) return products;
  const summaries = await ratingSummariesFor(products.map((product) => product.id));
  return products.map((product) => {
    const summary = summaries.get(String(product.id)) || EMPTY_SUMMARY;
    return {
      ...product,
      rating: summary.rating,
      reviewCount: summary.reviewCount,
    };
  });
};
