import { tokenErrorMessage, verifySessionToken } from "../lib/tokens.js";

/**
 * Extracts the token from an `Authorization: Bearer <token>` header.
 *
 * The scheme is checked explicitly: a header such as `Basic <token>` is not
 * a bearer credential and must not be accepted.
 *
 * @param {unknown} header
 * @returns {string | null}
 */
export const extractBearerToken = (header) => {
  if (typeof header !== "string") return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const [scheme, token] = parts;
  if (scheme.toLowerCase() !== "bearer") return null;
  return token || null;
};

export const authMiddleware = (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "No token provided",
    });
  }

  try {
    req.user = verifySessionToken(token);
    return next();
  } catch (error) {
    // A missing or misconfigured secret is a server fault, not a client one,
    // but the response must not say so — that would tell an attacker which
    // part of the request was wrong.
    return res.status(401).json({
      success: false,
      message: tokenErrorMessage(error),
    });
  }
};

export const adminMiddleware = (req, res, next) => {
  // Defensive: never trust that authMiddleware ran.
  if (!req.user || req.user.role !== "ADMIN") {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to perform this action",
    });
  }
  return next();
};

/**
 * Attaches `req.user` when a valid token is present but never blocks the
 * request. Used for endpoints that work for both guests and logged in users.
 */
export const optionalAuthMiddleware = (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) return next();

  try {
    req.user = verifySessionToken(token);
  } catch {
    req.user = undefined;
  }
  return next();
};
