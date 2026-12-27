/**
 * Cross-origin policy for the API.
 *
 * The storefront is served from a different origin than the API, so the API
 * has to tell the browser which origins may read its responses. The allow
 * list is explicit: `CLIENT_ORIGINS` holds a comma separated list of trusted
 * storefront origins.
 *
 * Rules:
 *   - A configured origin is always allowed.
 *   - In production an origin that is not on the list is refused. When no list
 *     is configured at all, production refuses every cross-origin request
 *     instead of falling back to "allow everything".
 *   - Outside production the policy is relaxed so the local dev server and
 *     the preview iframe keep working, but the configured list still wins.
 *
 * The environment is read per request (not once at import time) so a
 * deployment can be reconfigured without a code change, and so tests can
 * exercise both modes.
 */

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** Splits `CLIENT_ORIGINS` into a normalised list of origins. */
export const parseAllowedOrigins = (raw) =>
  String(raw ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export const allowedOrigins = () => parseAllowedOrigins(process.env.CLIENT_ORIGINS);

export const isProduction = () => process.env.NODE_ENV === "production";

/**
 * True when the origin may read an API response.
 *
 * @param {string | undefined | null} origin the `Origin` request header
 * @returns {boolean}
 */
export const isOriginAllowed = (origin) => {
  // Non-browser clients (curl, health checks, the Razorpay webhook) send no
  // Origin header. They are not subject to the browser's same-origin policy.
  if (!origin) return true;

  const list = allowedOrigins();
  if (list.includes("*")) return true;
  if (list.includes(origin)) return true;

  if (isProduction()) return false;

  // Development: the storefront runs on a different port than the API, and
  // the cloud preview is served from a public host, so any origin is allowed
  // unless the deployment configured an explicit list.
  return list.length === 0 ? true : LOCAL_ORIGIN.test(origin);
};

/** Warns once at boot when production has no allow list configured. */
export const reportCorsConfiguration = () => {
  if (!isProduction()) return;
  if (allowedOrigins().length) return;
  console.error(
    "[cors] CLIENT_ORIGINS is not set. Every cross-origin browser request " +
      "will be refused. Set CLIENT_ORIGINS to a comma separated list of " +
      "trusted storefront origins.",
  );
};

/** The `cors` middleware options. */
export const corsOptions = () => ({
  origin(origin, callback) {
    // `false` sends no CORS headers, so the browser blocks the response while
    // non-browser clients (which send no Origin) are unaffected.
    callback(null, isOriginAllowed(origin));
  },
  credentials: false,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600,
  optionsSuccessStatus: 204,
});
