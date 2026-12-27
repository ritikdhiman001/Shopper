/**
 * Pure helpers for the product comparison list.
 *
 * The comparison is stored in localStorage as a small array of product ids, so
 * every operation must tolerate malformed or very old stored data.
 */

export const COMPARE_LIMIT = 4;

const MAX_ID_LENGTH = 200;

const cleanId = (value) => {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const id = String(value).trim();
  if (!id || id.length > MAX_ID_LENGTH) return "";
  return id;
};

/** Deduplicates, caps and drops invalid ids from any stored value. */
export const sanitizeCompare = (value) => {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const id = cleanId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= COMPARE_LIMIT) break;
  }
  return out;
};

/**
 * Adds or removes an id.
 *
 * @returns {{ list: string[], status: "added" | "removed" | "full" }}
 * `full` means the limit was reached; the list is returned unchanged.
 */
export const toggleCompareId = (list, id) => {
  const current = sanitizeCompare(list);
  const key = cleanId(id);
  if (!key) return { list: current, status: "full" };

  if (current.includes(key)) {
    return { list: current.filter((item) => item !== key), status: "removed" };
  }
  if (current.length >= COMPARE_LIMIT) {
    return { list: current, status: "full" };
  }
  return { list: [...current, key], status: "added" };
};

export const removeCompareId = (list, id) => {
  const key = cleanId(id);
  return sanitizeCompare(list).filter((item) => item !== key);
};

/**
 * Indexes holding the best numeric value. Ties are all returned so equal
 * products are celebrated equally rather than one being picked arbitrarily.
 */
export const bestIndexes = (values, direction = "min") => {
  if (!Array.isArray(values) || !values.length) return [];
  let best = null;
  const numeric = values.map((value) => {
    // `Number(null)` and `Number("")` are 0, so blanks must be skipped before
    // coercion or an empty cell would masquerade as the cheapest option.
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  });
  numeric.forEach((number) => {
    if (number === null) return;
    if (best === null || (direction === "min" ? number < best : number > best)) {
      best = number;
    }
  });
  if (best === null) return [];
  return numeric
    .map((number, index) => (number === best ? index : -1))
    .filter((index) => index >= 0);
};

const discountPercent = (product) => {
  const original = Number(product?.price);
  const discounted = Number(product?.discountPrice);
  if (!original || original <= discounted) return 0;
  return ((original - discounted) / original) * 100;
};

/**
 * The single product offering the best value overall: the lowest current
 * price, then the highest rating, then the biggest discount. Returns null for
 * an empty list.
 */
export const bestValueId = (items = []) => {
  if (!Array.isArray(items) || !items.length) return null;
  const priceOf = (product) => {
    const value = product?.discountPrice;
    if (value === null || value === undefined || value === "") return Infinity;
    const number = Number(value);
    return Number.isFinite(number) ? number : Infinity;
  };
  let best = items[0];
  for (const candidate of items.slice(1)) {
    const priceA = priceOf(best);
    const priceB = priceOf(candidate);
    if (priceB !== priceA) {
      if (priceB < priceA) best = candidate;
      continue;
    }
    const ratingA = Number(best?.rating) || 0;
    const ratingB = Number(candidate?.rating) || 0;
    if (ratingB !== ratingA) {
      if (ratingB > ratingA) best = candidate;
      continue;
    }
    if (discountPercent(candidate) > discountPercent(best)) best = candidate;
  }
  return best?.id ?? null;
};
