import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LoaderCircle, Mail } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getEmailPreferences,
  getEmailPreferencesByToken,
  updateEmailPreferences,
  updateEmailPreferencesByToken,
} from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { AuthShell } from "./Login";
import { usePageMeta } from "../hooks/usePageMeta";

const Toggle = ({ id, label, hint, checked, onChange, disabled }) => (
  <label
    htmlFor={id}
    className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3"
  >
    <span className="min-w-0">
      <span className="block text-sm font-semibold text-ink">{label}</span>
      <span className="mt-0.5 block text-xs text-muted">{hint}</span>
    </span>
    <span className="relative mt-0.5 inline-flex shrink-0 items-center">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        className="peer sr-only"
      />
      <span className="h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40" />
      <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-5" />
    </span>
  </label>
);

const EmailPreferences = () => {
  usePageMeta({
    title: "Email preferences",
    description: "Choose which emails Shopper sends you.",
    noindex: true,
  });

  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const hasSession = Boolean(localStorage.getItem("token"));

  const [marketing, setMarketing] = useState(false);
  const [orderUpdates, setOrderUpdates] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const request =
      token || !hasSession
        ? token
          ? getEmailPreferencesByToken(token)
          : Promise.reject(new Error("Open this page from an email link or sign in."))
        : getEmailPreferences();

    request
      .then((res) => {
        if (!active) return;
        setMarketing(Boolean(res?.data?.marketing));
        setOrderUpdates(res?.data?.orderUpdates !== false);
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load your preferences");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, hasSession]);

  const save = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const patch = { marketing, orderUpdates };
      if (token) await updateEmailPreferencesByToken(token, patch);
      else await updateEmailPreferences(patch);
      setSaved(true);
      toast.success("Email preferences saved");
    } catch (err) {
      toast.error(err.message || "Could not save your preferences");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell
      title="Email preferences"
      subtitle="Choose what lands in your inbox. Order and security messages are always sent."
      footer={
        <Link to="/" className="font-semibold text-ink underline-offset-4 hover:underline">
          Back to store
        </Link>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted">
          <LoaderCircle size={16} className="animate-spin" /> Loading your preferences…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-line bg-mist px-4 py-5 text-sm">
          <p className="font-semibold text-ink">We could not load your preferences</p>
          <p className="mt-1 text-muted">{error}</p>
          <Link
            to="/login"
            className="mt-3 inline-block text-sm font-semibold text-brand-text underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Toggle
            id="pref-marketing"
            label="Offers and new arrivals"
            hint="Occasional marketing email. You can unsubscribe at any time."
            checked={marketing}
            onChange={setMarketing}
            disabled={saving}
          />
          <Toggle
            id="pref-order-updates"
            label="Order status updates"
            hint="Shipping and delivery updates for your orders."
            checked={orderUpdates}
            onChange={setOrderUpdates}
            disabled={saving}
          />
          <div className="mt-1 flex items-center gap-3 text-xs text-faint">
            <Mail size={14} /> Payment receipts and password resets are always sent.
          </div>
          <Button onClick={save} size="lg" className="mt-2 w-full" disabled={saving}>
            {saving ? "Saving…" : saved ? "Saved" : "Save preferences"}
          </Button>
        </div>
      )}
    </AuthShell>
  );
};

export default EmailPreferences;
