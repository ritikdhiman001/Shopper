/**
 * Thin email sender using Resend's HTTP API (no native dependency).
 * Disabled when RESEND_API_KEY is not set.
 */
const RESEND_URL = "https://api.resend.com/emails";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value) =>
  typeof value === "string" && EMAIL_PATTERN.test(value.trim());

export const mailerEnabled = () => Boolean(process.env.RESEND_API_KEY);

export const sendMail = async ({ to, subject, text, from }) => {
  const recipient = typeof to === "string" ? to.trim() : "";
  const sender = (from || process.env.MAIL_FROM || "Shopper <onboarding@resend.dev>").trim();

  if (!isValidEmail(recipient)) {
    const error = new Error(`Invalid recipient address: "${recipient}"`);
    error.code = "INVALID_RECIPIENT";
    throw error;
  }
  if (!subject) {
    const error = new Error("Missing email subject");
    error.code = "MISSING_SUBJECT";
    throw error;
  }
  if (!mailerEnabled()) {
    const error = new Error("RESEND_API_KEY is not configured");
    error.code = "MAILER_DISABLED";
    throw error;
  }

  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: sender, to: recipient, subject, text: text || "" }),
  });

  const payload = await res.json().catch(() => ({}));

  // Log the raw provider response payload for debugging. Resend returns
  // { id, object: "email" } on success and { message: ... } on failure.
  if (!res.ok) {
    console.error(
      `[mailer] Resend request failed (${res.status}):`,
      JSON.stringify(payload),
    );
    const error = new Error(
      payload?.message || `Resend request failed (${res.status})`,
    );
    error.status = res.status;
    error.code = "RESEND_API_ERROR";
    error.providerResponse = payload;
    throw error;
  }

  if (!payload?.id) {
    console.error("[mailer] Resend response missing id:", payload);
    const error = new Error("Resend response missing id");
    error.code = "RESEND_INVALID_RESPONSE";
    throw error;
  }
  return payload;
};