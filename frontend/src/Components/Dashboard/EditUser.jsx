import { api, authHeader } from "../../lib/api";
import { X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useState } from "react";
import { fieldClass, Spinner } from "../UI/Primitives";

const labelClass = "text-xs font-semibold uppercase tracking-wide text-muted";

const EditUser = ({ user, onClose, refreshUser }) => {
  const { name, email, address, phone } = user;
  const [formData, setFormData] = useState({
    name: name || "",
    email: email || "",
    address: address || "",
    phone: phone || "",
  });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    const { name: key, value } = e.target;
    setFormData((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const validate = () => {
    const next = {};
    if (!formData.name.trim()) next.name = "Name is required";
    if (!/^\S+@\S+\.\S+$/.test(formData.email.trim()))
      next.email = "Enter a valid email";
    if (!formData.address.trim()) next.address = "Address is required";
    if (!/^\d{10}$/.test(formData.phone.replace(/\s/g, "")))
      next.phone = "Enter a 10-digit phone";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setSaving(true);
      await api.put(`/admin/user/${user.id}`, formData, authHeader());
      toast.success("User updated successfully");
      refreshUser();
      onClose();
    } catch (error) {
      toast.error(error.message || "Failed to update user");
    } finally {
      setSaving(false);
    }
  };

  const inputClass = (key) =>
    `${fieldClass} ${errors[key] ? "border-red-400 focus:border-red-500" : ""}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit user profile"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative max-h-[90vh] w-full max-w-lg animate-pop overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            Edit User Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <form className="flex flex-col gap-4 p-6" onSubmit={handleSubmit}>
          <label htmlFor="edit-name" className="flex flex-col gap-1.5">
            <span className={labelClass}>Full Name</span>
            <input
              id="edit-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className={inputClass("name")}
            />
            {errors.name ? (
              <p className="text-xs text-red-600">{errors.name}</p>
            ) : null}
          </label>

          <label htmlFor="edit-email" className="flex flex-col gap-1.5">
            <span className={labelClass}>Email Address</span>
            <input
              id="edit-email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className={inputClass("email")}
            />
            {errors.email ? (
              <p className="text-xs text-red-600">{errors.email}</p>
            ) : null}
          </label>

          <label htmlFor="edit-address" className="flex flex-col gap-1.5">
            <span className={labelClass}>Address</span>
            <input
              id="edit-address"
              type="text"
              name="address"
              value={formData.address}
              onChange={handleChange}
              className={inputClass("address")}
            />
            {errors.address ? (
              <p className="text-xs text-red-600">{errors.address}</p>
            ) : null}
          </label>

          <label htmlFor="edit-phone" className="flex flex-col gap-1.5">
            <span className={labelClass}>Phone Number</span>
            <input
              id="edit-phone"
              type="tel"
              inputMode="numeric"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              className={inputClass("phone")}
            />
            {errors.phone ? (
              <p className="text-xs text-red-600">{errors.phone}</p>
            ) : null}
          </label>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-line text-sm font-semibold text-ink transition-colors hover:bg-mist"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-on-ink transition-all hover:bg-ink-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <Spinner className="h-4 w-4" /> : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditUser;
