import { useCallback, useEffect, useState } from "react";
import {
  LoaderCircle,
  Mail,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getAdminEmailSettings,
  getAdminEmails,
  handleAdminAuthFailure,
  retryAdminEmail,
  updateAdminEmailSettings,
} from "../../lib/api";
import { Button } from "../UI/Primitives";
import { usePageMeta } from "../../hooks/usePageMeta";

const STATUS_STYLES = {
  SENT: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  FAILED: "bg-red-500/10 text-red-600 dark:text-red-400",
  QUEUED: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  SENDING: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  SKIPPED: "bg-mist text-muted",
};

const STATUS_FILTERS = ["all", "SENT", "QUEUED", "FAILED"];
const LIMIT = 15;

const TOGGLES = [
  ["notifyNewOrder", "New orders", "Alert when an order is placed."],
  ["notifyFailedPayment", "Failed payments", "Alert when a payment attempt fails."],
  ["notifyNewCustomer", "New customers", "Alert when someone registers."],
  ["notifyNewReview", "New reviews", "Alert when a product review is left."],
];

const StatusPill = ({ status }) => (
  <span
    className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${
      STATUS_STYLES[status] || STATUS_STYLES.SKIPPED
    }`}
  >
    {status}
  </span>
);

const AdminEmails = () => {
  usePageMeta({ title: "Admin email", noindex: true });

  const [settings, setSettings] = useState(null);
  const [recipients, setRecipients] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [error, setError] = useState("");
  const [retryingId, setRetryingId] = useState("");

  const loadSettings = useCallback(() => {
    getAdminEmailSettings()
      .then((res) => {
        setSettings(res?.data || null);
        setRecipients((res?.data?.recipients || []).join(", "));
      })
      .catch((err) => {
        if (handleAdminAuthFailure(err)) return;
        toast.error(err.message || "Could not load email settings");
      });
  }, []);

  const loadLogs = useCallback((nextPage = page) => {
    setLoadingLogs(true);
    setError("");
    getAdminEmails({
      page: nextPage,
      limit: LIMIT,
      status: status === "all" ? undefined : status,
    })
      .then((res) => {
        setLogs(Array.isArray(res?.data) ? res.data : []);
        setPagination(res?.pagination ?? null);
      })
      .catch((err) => {
        if (handleAdminAuthFailure(err)) return;
        setError(err.message || "Could not load the delivery log");
      })
      .finally(() => setLoadingLogs(false));
  }, [page, status]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    loadLogs(page);
  }, [loadLogs, page]);

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await updateAdminEmailSettings({
        ...Object.fromEntries(TOGGLES.map(([key]) => [key, Boolean(settings?.[key])])),
        recipients: recipients
          .split(",")
          .map((email) => email.trim())
          .filter(Boolean),
      });
      setSettings(res?.data || settings);
      setRecipients((res?.data?.recipients || []).join(", "));
      toast.success("Email settings saved");
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const retry = async (id) => {
    setRetryingId(id);
    try {
      await retryAdminEmail(id);
      toast.success("Queued for another attempt");
      loadLogs(page);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not retry this email");
    } finally {
      setRetryingId("");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
          Email notifications
        </h1>
        <p className="text-sm text-muted">
          Configure admin alerts and audit every transactional message.
        </p>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-ink">Admin alerts</h2>
            <p className="text-xs text-muted">
              Sent to these recipients for each enabled event.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
              settings?.resendConfigured
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
            }`}
          >
            <Mail size={12} />
            {settings?.resendConfigured ? "Resend connected" : "Provider not configured"}
          </span>
        </div>

        <div className="mt-4">
          <label htmlFor="admin-recipients" className="text-xs font-semibold text-ink">
            Recipients
          </label>
          <input
            id="admin-recipients"
            value={recipients}
            onChange={(event) => setRecipients(event.target.value)}
            placeholder="ops@example.com, owner@example.com"
            className="mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink"
          />
          <p className="mt-1 text-[11px] text-faint">
            Comma separated. Leave empty to fall back to ADMIN_EMAILS or admin accounts.
          </p>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {TOGGLES.map(([key, label, hint]) => (
            <label
              key={key}
              htmlFor={`toggle-${key}`}
              className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-line bg-mist/50 px-3 py-2.5"
            >
              <span>
                <span className="block text-sm font-semibold text-ink">{label}</span>
                <span className="block text-[11px] text-muted">{hint}</span>
              </span>
              <input
                id={`toggle-${key}`}
                type="checkbox"
                checked={Boolean(settings?.[key])}
                onChange={(event) =>
                  setSettings((current) => ({ ...current, [key]: event.target.checked }))
                }
                className="mt-1 h-4 w-4 accent-[#ff5a1f]"
              />
            </label>
          ))}
        </div>

        <div className="mt-4 flex justify-end">
          <Button onClick={saveSettings} disabled={savingSettings}>
            {savingSettings ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save settings
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
          <div>
            <h2 className="font-semibold text-ink">Delivery log</h2>
            <p className="text-xs text-muted">
              Every outbound message, its attempts and errors.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-line p-1">
              {STATUS_FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setStatus(value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    status === value
                      ? "bg-ink text-on-ink"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {value === "all" ? "All" : value}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => loadLogs(page)}
              aria-label="Refresh delivery log"
              className="grid h-8 w-8 place-items-center rounded-lg border border-line text-muted hover:text-ink"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {loadingLogs ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted">
            <LoaderCircle size={16} className="animate-spin" /> Loading…
          </div>
        ) : error ? (
          <p className="p-6 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted">
            <Send size={20} className="text-faint" />
            No email has been sent yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide text-faint">
                  <th className="px-5 py-3 font-semibold">Message</th>
                  <th className="px-3 py-3 font-semibold">Recipient</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Attempts</th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-line/60 last:border-0">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-ink">{log.subject}</div>
                      <div className="text-[11px] text-faint">{log.type}</div>
                      {log.lastError ? (
                        <div className="mt-1 max-w-xs truncate text-[11px] text-red-600 dark:text-red-400">
                          {log.lastError}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-muted">{log.recipient}</td>
                    <td className="px-3 py-3">
                      <StatusPill status={log.status} />
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {log.attempts}/{log.maxAttempts}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {log.status === "FAILED" ? (
                        <button
                          type="button"
                          onClick={() => retry(log.id)}
                          disabled={retryingId === log.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-mist disabled:opacity-60"
                        >
                          <RefreshCw
                            size={12}
                            className={retryingId === log.id ? "animate-spin" : ""}
                          />
                          Retry
                        </button>
                      ) : (
                        <span className="text-[11px] text-faint">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.total > 0 ? (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
            <span>
              Page {pagination.page} · {pagination.total} total
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                disabled={pagination.page <= 1}
                className="rounded-lg border border-line px-3 py-1.5 font-semibold disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((value) => value + 1)}
                disabled={!pagination.hasMore}
                className="rounded-lg border border-line px-3 py-1.5 font-semibold disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
};

export default AdminEmails;
