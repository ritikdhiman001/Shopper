import { useEffect, useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import PhoneInput from "../UI/PhoneInput";
import { Button, Input } from "../UI/Primitives";
import { isProfileDirty, validateProfileForm } from "../../lib/profile";

/**
 * Personal information card.
 *
 * The form is read-only until the shopper asks to edit it, and the Save button
 * stays disabled until something actually changed. Only name, email and phone
 * are editable — the role, the account id and the photo are handled elsewhere
 * and are rejected by the API anyway.
 */
export default function PersonalInfo({ profile, onSave }) {
  // The profile may be missing or incomplete, so it is normalised once here
  // and every field below reads from that safe copy.
  const saved =
    profile && typeof profile === "object" ? profile : {};

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: saved.name || "",
    email: saved.email || "",
    phone: saved.phone || "",
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Keep the form in step with the saved profile (after an edit, or when the
  // page is reloaded with newer data).
  useEffect(() => {
    setForm({
      name: saved.name || "",
      email: saved.email || "",
      phone: saved.phone || "",
    });
    setErrors({});
    setEditing(false);
  }, [saved.name, saved.email, saved.phone]);

  const set = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const cancel = () => {
    setForm({
      name: saved.name || "",
      email: saved.email || "",
      phone: saved.phone || "",
    });
    setErrors({});
    setEditing(false);
  };

  const save = async () => {
    const nextErrors = validateProfileForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      await onSave?.({
        name: form.name,
        email: form.email,
        phone: form.phone,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const dirty = isProfileDirty(form, saved);

  const rows = [
    { label: "Full name", value: form.name || "—" },
    { label: "Email address", value: form.email || "—" },
    { label: "Phone number", value: form.phone || "—" },
  ];

  return (
    <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Personal information
          </h2>
          <p className="mt-1 text-sm text-muted">
            The details used for your orders and delivery updates.
          </p>
        </div>

        {!editing ? (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil size={14} /> Edit profile
          </Button>
        ) : null}
      </div>

      {editing ? (
        <div className="mt-6 animate-rise grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="profile-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Full name
            </label>
            <Input
              id="profile-name"
              value={form.name}
              onChange={set("name")}
              placeholder="Your name"
              autoComplete="name"
              className={errors.name ? "border-red-400" : ""}
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-red-600">{errors.name}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Email address
            </label>
            <Input
              id="profile-email"
              type="email"
              value={form.email}
              onChange={set("email")}
              placeholder="you@example.com"
              autoComplete="email"
              className={errors.email ? "border-red-400" : ""}
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-red-600">{errors.email}</p>
            ) : null}
          </div>

          <div>
            <PhoneInput
              id="profile-phone"
              label="Phone number"
              value={form.phone}
              onChange={(next) => {
                setForm((prev) => ({ ...prev, phone: next }));
                setErrors((prev) => ({ ...prev, phone: "" }));
              }}
              error={errors.phone}
              hint="Used for delivery updates only."
              required
              autoComplete="tel"
            />
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={saving || !dirty}>
              {saving ? "Saving…" : (
                <>
                  <Check size={15} /> Save changes
                </>
              )}
            </Button>
            <Button variant="ghost" onClick={cancel} disabled={saving}>
              <X size={15} /> Cancel
            </Button>
            {!dirty ? (
              <span className="text-xs text-faint">
                Make a change to save.
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <dl className="mt-6 grid gap-4 sm:grid-cols-3">
          {rows.map((row) => (
            <div
              key={row.label}
              className="rounded-2xl border border-line bg-mist/40 p-4"
            >
              <dt className="text-xs font-semibold uppercase tracking-wide text-faint">
                {row.label}
              </dt>
              <dd className="mt-1 truncate text-sm font-semibold text-ink">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
