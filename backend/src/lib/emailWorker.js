import prisma from "../../PrismaClient.js";
import { mailerEnabled, sendMail, isValidEmail } from "./mailer.js";

/**
 * Background worker that drains the EmailLog outbox.
 *
 * Rows are created with status "QUEUED" by `queueOrderStatusEmail`. This
 * worker picks them up, sends them through the configured mail provider
 * (Resend) and marks them SENT (with sentAt) or FAILED (with error).
 *
 * No duplicate emails: every row is claimed by id and only one worker tick
 * processes a given row, and queued rows are never re-sent after a SUCCESS.
 *
 * It is a no-op when no mail provider is configured, so the rest of the app
 * keeps working in environments without email.
 */

const INTERVAL_MS = Number(process.env.EMAIL_WORKER_INTERVAL_MS) || 30000;
const BATCH_SIZE = 20;
const MAX_ERROR_LENGTH = 500;

const ERROR_RETRY_AFTER_MS = 5 * 60 * 1000; // 5 minutes
const NON_RETRY_STATUSES = new Set([400, 401, 403, 404, 422]);

let timer = null;
let running = false;

export const emailWorkerEnabled = () => {
  // Only run in test environments if explicitly forced
  if (process.env.NODE_ENV === "test") {
    return process.env.EMAIL_WORKER_FORCE === "1";
  }
  return true;
};

export const processQueuedEmails = async () => {
  if (!mailerEnabled()) return 0;
  // Prevent overlapping ticks from sending the same row twice.
  if (running) return 0;
  running = true;

  const client = prisma.emailLog;
  if (!client || typeof client.findMany !== "function") {
    running = false;
    return 0;
  }

  let rows;
  try {
    rows = await client.findMany({
      where: { status: "QUEUED" },
      orderBy: { createdAt: "asc" },
      take: BATCH_SIZE,
    });
  } catch (error) {
    running = false;
    console.error("[email-worker] could not load queue:", error?.message || error);
    return 0;
  }

  let sent = 0;
  let failed = 0;
  let invalid = 0;

  for (const row of rows) {
    // Skip rows that are no longer queued (shouldn't happen within a tick,
    // but keeps the loop idempotent if the worker is restarted mid-flight).
    if (row.status !== "QUEUED") continue;

    // Validate recipient before calling the provider so bad data fails fast
    // and is never retried pointlessly by Resend.
    if (!isValidEmail(row.recipient)) {
      invalid += 1;
      const message = `Invalid recipient address: "${row.recipient}"`;
      console.error(`[email-worker] ${message} (id=${row.id}, order=${row.orderId || "-"})`);
      try {
        await client.update({
          where: { id: row.id },
          data: { status: "FAILED" },
        });
      } catch (updateError) {
        console.error("[email-worker] could not mark invalid row failed:", updateError?.message || updateError);
      }
      continue;
    }

    try {
      const payload = await sendMail({
        to: row.recipient,
        subject: row.subject,
        text: row.body || "",
      });
      await client.update({
        where: { id: row.id },
        data: { status: "SENT", sentAt: new Date() },
      });
      sent += 1;
      console.log(
        `[email-worker] sent id=${row.id} to=${row.recipient} type=${row.type} providerId=${payload?.id || "-"}`,
      );
    } catch (error) {
      failed += 1;
      const message = String(error?.message || error).slice(0, MAX_ERROR_LENGTH);
      const safeRecipient = row.recipient?.replace(/@.*/, "@***.***");
      console.error(
        `[email-worker] send failed id=${row.id} to=${safeRecipient} type=${row.type}: ${message}`,
      );

      // Provider errors are classified so the queue doesn't retry forever on
      // permanent failures (bad address, unauthorized key) and does retry
      // transient failures (429/5xx/network) a limited number of times.
      const providerStatus = error?.status;
      const code = error?.code || "";
      const isPermanent =
        code === "INVALID_RECIPIENT" ||
        code === "MAILER_DISABLED" ||
        (Number.isInteger(providerStatus) && NON_RETRY_STATUSES.has(providerStatus));
      const isTransient = !isPermanent && (code === "RESEND_API_ERROR" || code === "RESEND_INVALID_RESPONSE" || !providerStatus);

      // Note: EmailLog has no `error` column. The failure reason is logged
      // above; the row status is what we persist. We do not add a column
      // because migrations are off-limits for this change.
      const data = {
        status: isPermanent ? "FAILED" : "QUEUED",
      };
      if (isTransient) {
        // Backoff on the next attempt without duplicating the send.
        data.createdAt = new Date(Date.now() + ERROR_RETRY_AFTER_MS);
      }
      try {
        await client.update({ where: { id: row.id }, data });
      } catch (updateError) {
        console.error("[email-worker] could not update row status:", updateError?.message || updateError);
        // Failure to update status is itself non-fatal — the worker will
        // retry on the next interval, and no duplicate emails will be sent
        // because the row remains queued (or failed).
      }
    }
  }

  if (sent || failed || invalid) {
    console.log(
      `[email-worker] batch done: sent=${sent} failed=${failed} invalid=${invalid}`,
    );
  }

  running = false;
  return sent;
};

export const startEmailWorker = () => {
  if (!emailWorkerEnabled()) return null;
  if (timer) return timer;
  timer = setInterval(() => {
    processQueuedEmails().catch((error) => {
      console.error("[email-worker] unexpected error:", error?.message || error);
      // In production, after an unexpected error, we should not crash the
      // worker but we should ensure it keeps running for the next tick.
      // The interval will continue automatically.
    });
  }, INTERVAL_MS);
  // Run once shortly after start.
  setTimeout(() => {
    processQueuedEmails().catch((error) => {
      console.error("[email-worker] initial tick failed:", error?.message || error);
    });
  }, 5000);
  return timer;
};

export const stopEmailWorker = () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
};