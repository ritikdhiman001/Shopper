import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import AddressFields from "../UI/AddressFields";
import PhoneInput from "../UI/PhoneInput";
import { Button, Input, Modal, fieldClass } from "../UI/Primitives";
import {
  addressToForm,
  addressToPayload,
  validateAddressForm,
} from "../../lib/profile";

const inputClass = fieldClass;

/**
 * Add / edit form for a saved address.
 *
 * The location fields are the shared `AddressFields` component, so a saved
 * address uses exactly the same country → state → city → area → landmark
 * cascade as checkout. The server re-validates every value.
 */
export default function AddressFormModal({ open, address, onClose, onSubmit }) {
  const [form, setForm] = useState(() => addressToForm(address));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Reload the form whenever the modal opens for a different address.
  useEffect(() => {
    if (!open) return;
    setForm(addressToForm(address));
    setErrors({});
  }, [open, address]);

  const applyAddress = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((key) => {
        next[key] = "";
      });
      return next;
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = validateAddressForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      await onSubmit?.(addressToPayload(form), {
        isDefault: Boolean(form.isDefault),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={address ? "Edit address" : "Add a new address"}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={submit} className="grid gap-4 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="addr-label"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Label
            </label>
            <Input
              id="addr-label"
              value={form.label}
              onChange={(event) => {
                setForm((prev) => ({ ...prev, label: event.target.value }));
                setErrors((prev) => ({ ...prev, label: "" }));
              }}
              placeholder="Home, Work…"
              maxLength={40}
              className={errors.label ? "border-red-400" : ""}
            />
            {errors.label ? (
              <p className="mt-1 text-xs text-red-600">{errors.label}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="addr-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Recipient name
            </label>
            <Input
              id="addr-name"
              value={form.name}
              onChange={(event) => {
                setForm((prev) => ({ ...prev, name: event.target.value }));
                setErrors((prev) => ({ ...prev, name: "" }));
              }}
              placeholder="Who receives the parcel"
              autoComplete="name"
              className={errors.name ? "border-red-400" : ""}
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-red-600">{errors.name}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <PhoneInput
              id="addr-phone"
              label="Contact number"
              value={form.phone}
              onChange={(next) => {
                setForm((prev) => ({ ...prev, phone: next }));
                setErrors((prev) => ({ ...prev, phone: "" }));
              }}
              error={errors.phone}
              required
              autoComplete="tel"
            />
          </div>
        </div>

        <AddressFields
          value={form}
          onChange={applyAddress}
          errors={errors}
          fieldClass={inputClass}
          idPrefix="addr"
        />

        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={Boolean(form.isDefault)}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, isDefault: event.target.checked }))
            }
            className="h-4 w-4 rounded border-line text-brand-solid accent-[var(--c-brand)]"
          />
          Use as my default shipping address
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : (
              <>
                <Check size={15} /> {address ? "Save address" : "Add address"}
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
