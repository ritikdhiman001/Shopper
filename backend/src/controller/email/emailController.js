import { sendServerError } from "../../lib/errors.js";
import {
  getAdminEmailSettings,
  getEmailPreference,
  listEmailLogs,
  retryEmailLog,
  updateAdminEmailSettings,
  updateEmailPreference,
} from "../../lib/email/service.js";
import { escapeHtml, renderLayout } from "../../lib/email/templates.js";
import {
  preferencesUrl,
  verifyUnsubscribeToken,
} from "../../lib/email/tokens.js";

const publicPreference = (preference) => ({
  marketing: preference.marketing === true,
  orderUpdates: preference.orderUpdates !== false,
});

const invalidToken = {
  success: false,
  message: "This link is invalid or has expired",
};

/** GET /api/email/preferences (signed in) */
export const getMyEmailPreferences = async (req, res) => {
  try {
    const preference = await getEmailPreference(req.user.id);
    return res.status(200).json({
      success: true,
      data: {
        ...publicPreference(preference),
        preferencesUrl: preferencesUrl(req.user.id),
      },
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** PUT /api/email/preferences { marketing?, orderUpdates? } (signed in) */
export const updateMyEmailPreferences = async (req, res) => {
  try {
    const preference = await updateEmailPreference(req.user.id, {
      marketing: req.body?.marketing,
      orderUpdates: req.body?.orderUpdates,
    });
    return res.status(200).json({
      success: true,
      message: "Email preferences saved",
      data: publicPreference(preference),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** GET /api/email/preferences/token?token=... (from an email link) */
export const getPreferencesByToken = async (req, res) => {
  const userId = verifyUnsubscribeToken(req.query?.token);
  if (!userId) return res.status(400).json(invalidToken);
  try {
    const preference = await getEmailPreference(userId);
    return res.status(200).json({
      success: true,
      data: publicPreference(preference),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** PUT /api/email/preferences/token { token, marketing?, orderUpdates? } */
export const updatePreferencesByToken = async (req, res) => {
  const userId = verifyUnsubscribeToken(req.body?.token);
  if (!userId) return res.status(400).json(invalidToken);
  try {
    const preference = await updateEmailPreference(userId, {
      marketing: req.body?.marketing,
      orderUpdates: req.body?.orderUpdates,
    });
    return res.status(200).json({
      success: true,
      message: "Email preferences saved",
      data: publicPreference(preference),
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

const unsubscribePage = ({ ok, message }) => renderLayout({
  preheader: "Manage your Shopper email preferences.",
  badge: "Email preferences",
  heading: ok ? "You are unsubscribed" : "That link did not work",
  intro: message,
  body: ok
    ? `<p style="margin:0;font-size:14px;line-height:1.7;color:#6b7280;">You will no longer receive marketing email from Shopper. Transactional messages about your orders and account still reach you.</p>`
    : `<p style="margin:0;font-size:14px;line-height:1.7;color:#6b7280;">The unsubscribe link may have expired or been mistyped. You can manage your preferences from your account.</p>`,
  cta: `<p style="margin:24px 0 0;"><a href="${escapeHtml(`${preferencesUrl("")}`)}" style="color:#cc3a08;font-weight:700;">Manage email preferences</a></p>`,
});

/** GET /api/email/unsubscribe?token=... (human click from an email) */
export const unsubscribe = async (req, res) => {
  const userId = verifyUnsubscribeToken(req.query?.token);
  if (!userId) {
    return res
      .status(400)
      .type("html")
      .send(unsubscribePage({ ok: false }));
  }
  try {
    await updateEmailPreference(userId, { marketing: false });
    return res
      .status(200)
      .type("html")
      .send(unsubscribePage({ ok: true, message: "Your marketing emails are now switched off." }));
  } catch (error) {
    console.error("[email] unsubscribe failed:", error?.message || error);
    return res
      .status(500)
      .type("html")
      .send(unsubscribePage({ ok: false }));
  }
};

/** GET /api/admin/email-settings */
export const getAdminEmailSettingsHandler = async (req, res) => {
  try {
    const settings = await getAdminEmailSettings();
    return res.status(200).json({ success: true, data: settings });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** PUT /api/admin/email-settings */
export const updateAdminEmailSettingsHandler = async (req, res) => {
  try {
    const settings = await updateAdminEmailSettings(req.body || {});
    return res.status(200).json({
      success: true,
      message: "Email settings saved",
      data: settings,
    });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** GET /api/admin/emails?status=&type=&page=&limit= */
export const listEmailLogsHandler = async (req, res) => {
  try {
    const { page, limit, status, type } = req.query;
    const result = await listEmailLogs({ page, limit, status, type });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return sendServerError(res, error);
  }
};

/** POST /api/admin/emails/:id/retry */
export const retryEmailLogHandler = async (req, res) => {
  try {
    const row = await retryEmailLog(req.params.id);
    if (!row) {
      return res.status(404).json({ success: false, message: "Email not found" });
    }
    return res.status(200).json({
      success: true,
      message: "Email queued for another attempt",
      data: { id: row.id, status: row.status },
    });
  } catch (error) {
    if (error?.code === "P2025") {
      return res.status(404).json({ success: false, message: "Email not found" });
    }
    return sendServerError(res, error);
  }
};
