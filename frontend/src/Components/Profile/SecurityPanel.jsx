import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button, Input } from "../UI/Primitives";
import { validatePasswordForm } from "../../lib/profile";

/**
 * Change-password panel.
 *
 * The current password must be supplied and is verified by the server before
 * the new one is stored, so a stolen session alone cannot take over the
 * account.
 */
export default function SecurityPanel({ onChange }) {
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = validatePasswordForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      await onChange?.({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    {
      key: "currentPassword",
      label: "Current password",
      autoComplete: "current-password",
    },
    {
      key: "newPassword",
      label: "New password",
      autoComplete: "new-password",
      hint: "At least 6 characters.",
    },
    {
      key: "confirmPassword",
      label: "Confirm new password",
      autoComplete: "new-password",
    },
  ];

  return (
    <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
      <h2 className="font-display text-lg font-semibold text-ink">
        Change password
      </h2>
      <p className="mt-1 text-sm text-muted">
        Use a long, unique password you do not use anywhere else.
      </p>

      <form onSubmit={submit} className="mt-6 grid max-w-md gap-4">
        {fields.map((field) => (
          <div key={field.key}>
            <label
              htmlFor={`pw-${field.key}`}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              {field.label}
            </label>
            <Input
              id={`pw-${field.key}`}
              type="password"
              value={form[field.key]}
              onChange={set(field.key)}
              placeholder={field.label}
              autoComplete={field.autoComplete}
              className={errors[field.key] ? "border-red-400" : ""}
            />
            {errors[field.key] ? (
              <p className="mt-1 text-xs text-red-600">{errors[field.key]}</p>
            ) : field.hint ? (
              <p className="mt-1 text-xs text-faint">{field.hint}</p>
            ) : null}
          </div>
        ))}

        <div>
          <Button type="submit" disabled={saving}>
            <KeyRound size={15} /> {saving ? "Updating…" : "Update password"}
          </Button>
        </div>
      </form>
    </section>
  );
}
