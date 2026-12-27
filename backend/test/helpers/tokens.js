/**
 * Mints session tokens for tests.
 *
 * The tests use the same signing path as the application so a token that the
 * API accepts in production is also accepted in the test suite. A token that
 * was signed differently (another algorithm, another issuer) is rejected —
 * that is covered by the security tests.
 */
import { signSessionToken } from "../../src/lib/tokens.js";

// The suite must not depend on a local .env file.
process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

/**
 * @param {string} id the user id
 * @param {"USER" | "ADMIN"} [role]
 * @returns {string}
 */
export const tokenFor = (id, role = "USER") => signSessionToken({ id, role });

export default tokenFor;
