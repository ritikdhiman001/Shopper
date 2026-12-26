/**
 * Session tokens.
 *
 * Every token is a short-lived, signed JWT. The verification options are
 * pinned so that a token minted elsewhere — with a different algorithm, a
 * different issuer, or a different audience — can never be replayed against
 * this API, even if it was signed with the same secret.
 */
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

export const TOKEN_ALGORITHM = "HS256";
export const TOKEN_ISSUER = "shopper-api";
export const TOKEN_AUDIENCE = "shopper-web";
export const TOKEN_TTL = "1d";

/**
 * Reads the signing secret from the environment.
 *
 * The secret is never written to source control. When it is missing the
 * caller gets a clear error instead of a silently unsigned token.
 *
 * @returns {string}
 */
export const getJwtSecret = () => {
  const secret = process.env.USERSECRETKEY;
  if (!secret || !secret.trim()) {
    throw new Error("USERSECRETKEY is not configured");
  }
  return secret;
};

/**
 * True when the secret is long enough to be worth brute forcing.
 *
 * Only a warning: a short secret still works, it is just weaker.
 */
export const isWeakSecret = () => {
  const secret = process.env.USERSECRETKEY || "";
  return secret.length < 32;
};

/**
 * Mints a session token for a signed-in user.
 *
 * @param {{ id: string, role?: string }} user
 * @returns {string}
 */
export const signSessionToken = ({ id, role }) => {
  if (!id) throw new Error("A user id is required to sign a session token");
  return jwt.sign(
    { id: String(id), role: role === "ADMIN" ? "ADMIN" : "USER" },
    getJwtSecret(),
    {
      algorithm: TOKEN_ALGORITHM,
      subject: String(id),
      jwtid: crypto.randomUUID(),
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      expiresIn: TOKEN_TTL,
    },
  );
};

/**
 * Verifies a session token.
 *
 * The algorithm, issuer and audience are all pinned. A token that fails any
 * of those checks is rejected, and the reason is reported separately so the
 * caller can tell an expired session from a forged one.
 *
 * @param {string} token
 * @returns {{ id: string, role: string, jti: string }}
 */
export const verifySessionToken = (token) => {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: [TOKEN_ALGORITHM],
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
  });

  const id = decoded.sub || decoded.id;
  if (!id) throw new Error("Token is missing a subject");

  return {
    ...decoded,
    id: String(id),
    role: decoded.role === "ADMIN" ? "ADMIN" : "USER",
  };
};

/**
 * A friendly reason for a failed verification.
 *
 * @param {Error & { name?: string }} error
 * @returns {string}
 */
export const tokenErrorMessage = (error) => {
  if (error?.name === "TokenExpiredError") return "Token expired";
  return "Invalid token";
};
