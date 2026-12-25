import prisma from "../../PrismaClient.js";

/** The activity kinds the notification centre understands. */
export const NOTIFICATION_TYPES = [
  "NEW_ORDER",
  "PAYMENT_FAILED",
  "NEW_REVIEW",
  "NEW_CUSTOMER",
];

const MAX_TITLE = 120;
const MAX_MESSAGE = 400;
const MAX_LINK = 200;

const clean = (value, max) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * Notifications are a side effect of business actions, never the action
 * itself. In the test environment they are skipped unless explicitly forced
 * so mocked-controller tests never write to a real database.
 */
export const notificationsEnabled = () =>
  process.env.NODE_ENV !== "test" || process.env.NOTIFICATIONS_FORCE === "1";

/**
 * Persists one admin notification.
 *
 * - `dedupeKey` makes the write idempotent: a repeated source event (a
 *   Razorpay webhook redelivery, a retried checkout) hits the unique index and
 *   is silently ignored, so admins never see the same event twice.
 * - It never throws. A notification failure must not roll back the payment,
 *   review or registration that triggered it.
 *
 * @returns {Promise<object|null>} the created row, or null when skipped/duplicate
 */
export const notify = async ({
  type,
  title,
  message,
  link = null,
  data = null,
  dedupeKey = null,
} = {}) => {
  if (!notificationsEnabled()) return null;
  if (!NOTIFICATION_TYPES.includes(type)) return null;

  const cleanTitle = clean(title, MAX_TITLE);
  const cleanMessage = clean(message, MAX_MESSAGE);
  if (!cleanTitle || !cleanMessage) return null;

  const record = {
    type,
    title: cleanTitle,
    message: cleanMessage,
    link: link ? clean(link, MAX_LINK) : null,
  };
  if (data !== null && data !== undefined) record.data = data;
  if (dedupeKey) record.dedupeKey = clean(dedupeKey, 200);

  try {
    const client = prisma.notification;
    // Defensive: a mock or an old client may not expose the model.
    if (!client || typeof client.create !== "function") return null;
    return await client.create({ data: record });
  } catch (error) {
    if (error?.code === "P2002") return null; // duplicate source event
    console.error(
      "[notifications] could not persist notification:",
      error?.message || error,
    );
    return null;
  }
};
