/**
 * Email canonicalisation for the User table.
 *
 * Emails are stored in lower case (every write path normalises first and a
 * case-insensitive unique index in the database blocks two accounts that
 * differ only in case). Login still has to accept whatever casing the person
 * types, so the lookup ignores case.
 *
 * The case-insensitive comparison is a plain parameterised equality on
 * `lower(email)`. A LIKE/ILIKE style match would treat `%` and `_` in the
 * submitted address as wildcards and could match a different account, so it
 * is deliberately not used.
 */
import prisma from "../../PrismaClient.js";

/**
 * The one canonical form of an email address used by the application.
 *
 * @param {unknown} value
 * @returns {string}
 */
export const normaliseEmail = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

/**
 * Finds a user by email address, ignoring case.
 *
 * @param {unknown} email
 * @returns {Promise<object | null>}
 */
export const findUserByEmail = async (email) => {
  const normalised = normaliseEmail(email);
  if (!normalised) return null;

  // Fast path: every stored address is lower case, so the unique index
  // answers this directly.
  const exact = await prisma.user.findUnique({
    where: { email: normalised },
  });
  if (exact) return exact;

  // Fallback for a database that still holds a legacy mixed-case address.
  const rows = await prisma.$queryRaw`
    SELECT id, name, phone, address, email, password, role, "createdAt", "updatedAt"
    FROM "User"
    WHERE lower(email) = ${normalised}
    LIMIT 2
  `;

  // More than one match means the database invariant is broken; refuse to
  // pick one arbitrarily.
  if (rows.length !== 1) return null;

  return rows[0];
};
