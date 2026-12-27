/**
 * A small in-memory rate limiter.
 *
 * This is intentionally dependency free. It protects a single instance from
 * brute force login attempts and payment spam. For a multi-instance
 * deployment, replace the store with a shared one (Redis) — the interface
 * stays the same.
 */

const buckets = new Map();

// Drop expired buckets periodically so the map cannot grow unbounded.
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}, 60_000);
sweep.unref?.();

const clientKey = (req) =>
  req.ip || req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || "unknown";

/**
 * @param {{
 *   windowMs?: number,
 *   max?: number | (() => number),
 *   message?: string,
 *   key?: string | ((req: import("express").Request) => string),
 *   includeIp?: boolean,
 * }} options
 *
 * `key` may be a function, which makes the bucket depend on the request
 * itself — an email address, for example. With `includeIp: false` such a
 * bucket is shared by every client, so one account cannot be attacked from
 * many addresses.
 */
export const rateLimit = ({
  windowMs = 60_000,
  max = 10,
  message = "Too many requests, please try again later",
  key = "default",
  includeIp = true,
} = {}) => {
  return (req, res, next) => {
    // `max` may be a function so a deployment can tune the limit through the
    // environment without a code change.
    const limit = typeof max === "function" ? Number(max()) : Number(max);
    if (!Number.isFinite(limit) || limit <= 0) return next();

    const scope = typeof key === "function" ? key(req) : key;
    const id = includeIp ? `${scope}:${clientKey(req)}` : String(scope);
    const now = Date.now();

    let entry = buckets.get(id);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(id, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, limit - entry.count);
    res.setHeader("X-RateLimit-Limit", String(limit));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > limit) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message });
    }

    return next();
  };
};

/** Test helper — clears all buckets. */
export const resetRateLimits = () => buckets.clear();
