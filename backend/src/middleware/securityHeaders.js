/**
 * Baseline security headers for every API response.
 *
 * The API only ever returns JSON, so the headers below are cheap and remove
 * the browser's default behaviour of sniffing content types or framing the
 * API inside another site.
 */
import { isProduction } from "../config/cors.js";

export const securityHeaders = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(), camera=(), microphone=(), usb=()",
  );
  res.setHeader("X-DNS-Prefetch-Control", "off");

  if (isProduction()) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  return next();
};

export default securityHeaders;
