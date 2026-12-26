import prisma from "../../../PrismaClient.js";
import {
  ADMIN_EMAIL_SETTING_KEY,
  DEFAULT_ADMIN_EMAIL_SETTINGS,
  emailsEnabled,
  getAdminFallbackRecipients,
  getBatchSize,
  getEmailFrom,
  getMaxAttempts,
  getReplyTo,
  getRetryDelayMs,
  getWorkerIntervalMs,
  isResendConfigured,
  workerEnabled,
} from "./config.js";

/**
 * The email service: a durable outbox, a background sender with exponential
 * backoff, customer preferences and admin alert settings.
 *
 * Business code only ever calls `enqueueEmail` (directly or through the domain
 * helpers in `events.js`). That write is guarded and never throws, so a mail
 * failure can never roll back a payment, order or registration.
 */

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

const normaliseRecipient = (value) => String(value ?? "").trim().toLowerCase();

const errorMessage = (error) =>
  String(error?.message || error || "Unknown email error").slice(0, 500);

// ---------------------------------------------------------------------------
// Provider transport
// ---------------------------------------------------------------------------

let transportOverride = null;

/** Test hook: replace the network transport. */
export const __setEmailTransport = (fn) => {
  transportOverride = typeof fn === "function" ? fn : null;
};

/** Test hook: restore the real transport. */
export const __resetEmailTransport = () => {
  transportOverride = null;
};

const sendViaResend = async ({
  to,
  subject,
  html,
  text,
  replyTo,
  reference,
}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(reference ? { "Idempotency-Key": String(reference).slice(0, 200) } : {}),
      },
      body: JSON.stringify({
        from: getEmailFrom(),
        to: [to],
        subject,
        html,
        ...(text ? { text } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: controller.signal,
    });

    const body = await response.text();
    if (!response.ok) {
      throw new Error(
        `Resend rejected the email (${response.status}): ${body.slice(0, 300)}`,
      );
    }

    let parsed = {};
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = {};
    }
    return { provider: "resend", id: parsed.id || null };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Email provider timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Sends one message now. Throws when the provider is unavailable so the worker
 * can record the failure and schedule a retry.
 */
export const sendEmailNow = async (message) => {
  if (transportOverride) {
    const result = await transportOverride(message);
    if (typeof result === "string") return { provider: "test", id: result };
    return { provider: "test", id: null, ...(result || {}) };
  }

  if (isResendConfigured()) {
    return sendViaResend({
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      replyTo: getReplyTo(),
      reference: message.reference,
    });
  }

  const localTransport =
    process.env.EMAIL_TRANSPORT === "console" ||
    process.env.NODE_ENV !== "production";

  if (localTransport) {
    console.log(
      `[email] (console transport) to=${message.to} subject="${message.subject}"`,
    );
    return { provider: "console", id: null };
  }

  throw new Error(
    "Email provider is not configured (set RESEND_API_KEY and EMAIL_FROM)",
  );
};

// ---------------------------------------------------------------------------
// Outbox
// ---------------------------------------------------------------------------

/**
 * Queues one email for each valid recipient.
 *
 * The write is idempotent when `dedupeKey` is provided: the key is scoped per
 * recipient and backed by a unique index, so webhook redeliveries and retried
 * checkouts never queue the same message twice.
 *
 * Never throws. Returns the created (or existing) rows, or [] when skipped.
 */
export const enqueueEmail = async ({
  type,
  to,
  subject,
  html,
  text = "",
  dedupeKey = null,
  metadata = null,
  scheduledAt = null,
}) => {
  if (!emailsEnabled()) return [];
  if (!type || !subject) return [];

  const client = prisma.emailLog;
  // Defensive: a mocked Prisma client in a unit test may not expose the model.
  if (!client || typeof client.create !== "function") return [];

  const recipients = (Array.isArray(to) ? to : [to])
    .map(normaliseRecipient)
    .filter((email) => EMAIL_PATTERN.test(email));
  if (!recipients.length) return [];

  const rows = [];
  for (const recipient of recipients) {
    const scopedKey = dedupeKey
      ? `${String(dedupeKey).slice(0, 200)}:${recipient}`.slice(0, 240)
      : null;

    const data = {
      type: String(type).slice(0, 80),
      recipient,
      subject: String(subject).slice(0, 200),
      status: "QUEUED",
      maxAttempts: getMaxAttempts(),
      payload: { html, text, metadata },
      ...(scopedKey ? { dedupeKey: scopedKey } : {}),
      ...(scheduledAt ? { scheduledAt } : {}),
    };

    try {
      rows.push(await client.create({ data }));
    } catch (error) {
      if (error?.code === "P2002" && scopedKey) {
        try {
          const existing = await client.findUnique({
            where: { dedupeKey: scopedKey },
          });
          if (existing) rows.push(existing);
        } catch {
          /* fall through — the email was already queued */
        }
        continue;
      }
      console.error(
        "[email] could not queue email:",
        errorMessage(error),
      );
    }
  }

  return rows;
};

const claimRow = async (client, row) => {
  if (typeof client.updateMany !== "function") return null;
  const claimed = await client.updateMany({
    where: { id: row.id, status: "QUEUED" },
    data: { status: "SENDING", attempts: { increment: 1 } },
  });
  if (!claimed?.count) return null;
  return client.findUnique({ where: { id: row.id } });
};

/**
 * Processes one batch of due emails. Exported so tests (and admin tooling) can
 * drain the queue deterministically without starting the interval worker.
 */
export const processEmailQueue = async ({ batch = getBatchSize(), now = new Date() } = {}) => {
  const client = prisma.emailLog;
  if (
    !client ||
    typeof client.findMany !== "function" ||
    typeof client.update !== "function"
  ) {
    return { processed: 0, results: [] };
  }

  // Recover rows left in SENDING by a crashed worker (for example a deploy in
  // the middle of a send) so a message is never stranded.
  if (typeof client.updateMany === "function") {
    try {
      await client.updateMany({
        where: {
          status: "SENDING",
          updatedAt: { lt: new Date(now.getTime() - 10 * 60_000) },
        },
        data: { status: "QUEUED", scheduledAt: now },
      });
    } catch {
      /* non-fatal */
    }
  }

  const due = await client.findMany({
    where: { status: "QUEUED", scheduledAt: { lte: now } },
    orderBy: { scheduledAt: "asc" },
    take: Math.max(1, batch),
  });

  const results = [];

  for (const row of due) {
    const current = await claimRow(client, row);
    if (!current) continue;

    const payload = current.payload || {};
    try {
      const sent = await sendEmailNow({
        to: current.recipient,
        subject: current.subject,
        html: payload.html || "",
        text: payload.text || "",
        reference: current.dedupeKey,
      });

      await client.update({
        where: { id: current.id },
        data: {
          status: "SENT",
          provider: sent.provider || "resend",
          providerId: sent.id || null,
          sentAt: new Date(),
          lastError: null,
        },
      });
      results.push({ id: current.id, status: "SENT" });
    } catch (error) {
      const attempts = Number(current.attempts) || 1;
      const exhausted = attempts >= (Number(current.maxAttempts) || getMaxAttempts());
      await client.update({
        where: { id: current.id },
        data: {
          status: exhausted ? "FAILED" : "QUEUED",
          lastError: errorMessage(error),
          ...(exhausted
            ? {}
            : { scheduledAt: new Date(now.getTime() + getRetryDelayMs(attempts)) }),
        },
      });
      results.push({
        id: current.id,
        status: exhausted ? "FAILED" : "RETRY",
        error: errorMessage(error),
      });
    }
  }

  return { processed: results.length, results };
};

let workerTimer = null;
let workerRunning = false;

/** Starts the background sender. Safe to call more than once. */
export const startEmailWorker = () => {
  if (workerTimer || !workerEnabled()) return false;

  const tick = async () => {
    if (workerRunning) return;
    workerRunning = true;
    try {
      const outcome = await processEmailQueue();
      if (outcome.processed) {
        console.log(`[email] worker processed ${outcome.processed} message(s)`);
      }
    } catch (error) {
      console.error("[email] worker tick failed:", errorMessage(error));
    } finally {
      workerRunning = false;
    }
  };

  tick();
  workerTimer = setInterval(tick, getWorkerIntervalMs());
  if (typeof workerTimer.unref === "function") workerTimer.unref();
  return true;
};

export const stopEmailWorker = () => {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = null;
  workerRunning = false;
};

/** Admin: paginated delivery log. */
export const listEmailLogs = async ({ page = 1, limit = 20, status, type } = {}) => {
  const client = prisma.emailLog;
  if (!client || typeof client.findMany !== "function") {
    return { data: [], pagination: { page, limit, total: 0, hasMore: false } };
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
  const where = {
    ...(status ? { status: String(status).toUpperCase() } : {}),
    ...(type ? { type: String(type) } : {}),
  };

  const [rows, total] = await Promise.all([
    client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      select: {
        id: true,
        type: true,
        recipient: true,
        subject: true,
        status: true,
        attempts: true,
        maxAttempts: true,
        lastError: true,
        provider: true,
        providerId: true,
        scheduledAt: true,
        sentAt: true,
        createdAt: true,
      },
    }),
    client.count ? client.count({ where }) : Promise.resolve(0),
  ]);

  return {
    data: rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      hasMore: safePage * safeLimit < total,
    },
  };
};

/** Admin: move a failed message back to the front of the queue. */
export const retryEmailLog = async (id) => {
  const client = prisma.emailLog;
  if (!client || typeof client.update !== "function") return null;
  return client.update({
    where: { id },
    data: {
      status: "QUEUED",
      attempts: 0,
      lastError: null,
      scheduledAt: new Date(),
    },
  });
};

// ---------------------------------------------------------------------------
// Customer preferences
// ---------------------------------------------------------------------------

const defaultPreference = (userId) => ({
  userId,
  marketing: false,
  orderUpdates: true,
});

/** Loads (or creates) the preference row, falling back to safe defaults. */
export const getEmailPreference = async (userId) => {
  if (!userId) return defaultPreference(null);
  const client = prisma.emailPreference;
  if (!client || typeof client.findUnique !== "function") {
    return defaultPreference(userId);
  }

  try {
    const existing = await client.findUnique({ where: { userId } });
    if (existing) return existing;
    try {
      return await client.create({ data: { userId } });
    } catch (error) {
      if (error?.code === "P2002") {
        return (await client.findUnique({ where: { userId } })) || defaultPreference(userId);
      }
      throw error;
    }
  } catch (error) {
    console.error("[email] could not load preferences:", errorMessage(error));
    return defaultPreference(userId);
  }
};

/** Updates only the fields provided. */
export const updateEmailPreference = async (userId, patch = {}) => {
  const current = await getEmailPreference(userId);
  const data = {
    ...(typeof patch.marketing === "boolean" ? { marketing: patch.marketing } : {}),
    ...(typeof patch.orderUpdates === "boolean"
      ? { orderUpdates: patch.orderUpdates }
      : {}),
  };
  const client = prisma.emailPreference;
  if (!client || typeof client.upsert !== "function") {
    return { ...current, ...data };
  }
  try {
    return await client.upsert({
      where: { userId },
      update: data,
      create: { userId, marketing: false, orderUpdates: true, ...data },
    });
  } catch (error) {
    console.error("[email] could not save preferences:", errorMessage(error));
    return { ...current, ...data };
  }
};

/** Status updates are opt-out; essential transaction mail is always sent. */
export const orderUpdatesEnabled = async (userId) => {
  if (!userId) return true;
  const preference = await getEmailPreference(userId);
  return preference.orderUpdates !== false;
};

/** Marketing mail is opt-in. */
export const marketingEnabled = async (userId) => {
  if (!userId) return false;
  const preference = await getEmailPreference(userId);
  return preference.marketing === true;
};

// ---------------------------------------------------------------------------
// Admin alert settings
// ---------------------------------------------------------------------------

const sanitiseRecipients = (value) =>
  (Array.isArray(value) ? value : [])
    .map(normaliseRecipient)
    .filter((email) => EMAIL_PATTERN.test(email))
    .slice(0, 20);

const readStoredSettings = async () => {
  const client = prisma.appSetting;
  if (!client || typeof client.findUnique !== "function") return {};
  try {
    const row = await client.findUnique({ where: { key: ADMIN_EMAIL_SETTING_KEY } });
    return row?.value && typeof row.value === "object" ? row.value : {};
  } catch (error) {
    console.error("[email] could not read admin settings:", errorMessage(error));
    return {};
  }
};

/** Effective admin settings: stored values merged over defaults and env. */
export const getAdminEmailSettings = async () => {
  const stored = await readStoredSettings();
  const recipients = sanitiseRecipients(stored.recipients);
  return {
    ...DEFAULT_ADMIN_EMAIL_SETTINGS,
    ...stored,
    recipients: recipients.length ? recipients : getAdminFallbackRecipients(),
    resendConfigured: isResendConfigured(),
  };
};

export const updateAdminEmailSettings = async (patch = {}) => {
  const current = await getAdminEmailSettings();
  const next = {
    recipients:
      patch.recipients === undefined
        ? current.recipients
        : sanitiseRecipients(patch.recipients),
    notifyNewOrder:
      typeof patch.notifyNewOrder === "boolean"
        ? patch.notifyNewOrder
        : current.notifyNewOrder,
    notifyFailedPayment:
      typeof patch.notifyFailedPayment === "boolean"
        ? patch.notifyFailedPayment
        : current.notifyFailedPayment,
    notifyNewCustomer:
      typeof patch.notifyNewCustomer === "boolean"
        ? patch.notifyNewCustomer
        : current.notifyNewCustomer,
    notifyNewReview:
      typeof patch.notifyNewReview === "boolean"
        ? patch.notifyNewReview
        : current.notifyNewReview,
  };

  const client = prisma.appSetting;
  if (client && typeof client.upsert === "function") {
    await client.upsert({
      where: { key: ADMIN_EMAIL_SETTING_KEY },
      update: { value: next },
      create: { key: ADMIN_EMAIL_SETTING_KEY, value: next },
    });
  }

  return { ...next, resendConfigured: current.resendConfigured };
};

/** Recipients for an admin alert, or [] when that alert is switched off. */
export const getAdminRecipients = async (eventKey) => {
  const settings = await getAdminEmailSettings();
  if (eventKey && settings[eventKey] === false) return [];
  if (settings.recipients.length) return settings.recipients;

  // Last resort: every admin account's email address.
  try {
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { email: true },
      take: 20,
    });
    return sanitiseRecipients(admins.map((admin) => admin.email));
  } catch {
    return [];
  }
};
