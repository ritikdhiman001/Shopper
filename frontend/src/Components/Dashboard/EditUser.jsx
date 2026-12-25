import { api, authHeader } from "../../lib/api";
import { X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useState } from "react";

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

  const inputClass =
    "w-full rounded-xl border border-gray-300 bg-white px-4 py-2 outline-none transition-colors focus:border-black disabled:bg-gray-50";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit user profile"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/50 px-6 py-4">
          <h2 className="text-xl font-semibold">Edit User Profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded-full p-1 text-black hover:bg-gray-200"
          >
            <X size={20} />
          </button>
        </div>

        <form className="p-6" onSubmit={handleSubmit}>
          <div className="py-1">
            <label className="text-[16px] font-medium" htmlFor="edit-name">
              Full Name
            </label>
            <input
              id="edit-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className={`${inputClass} ${errors.name ? "border-red-400" : ""}`}
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-red-600">{errors.name}</p>
            ) : null}
          </div>

          <div className="py-2">
            <label className="text-[16px] font-medium" htmlFor="edit-email">
              Email Address
            </label>
            <input
              id="edit-email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className={`${inputClass} ${errors.email ? "border-red-400" : ""}`}
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-red-600">{errors.email}</p>
            ) : null}
          </div>

          <div className="py-2">
            <label className="text-[16px] font-medium" htmlFor="edit-address">
              Address
            </label>
            <input
              id="edit-address"
              type="text"
              name="address"
              value={formData.address}
              onChange={handleChange}
              className={`${inputClass} ${errors.address ? "border-red-400" : ""}`}
            />
            {errors.address ? (
              <p className="mt-1 text-xs text-red-600">{errors.address}</p>
            ) : null}
          </div>

          <div className="py-2">
            <label className="text-[16px] font-medium" htmlFor="edit-phone">
              Phone Number
            </label>
            <input
              id="edit-phone"
              type="tel"
              inputMode="numeric"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              className={`${inputClass} ${errors.phone ? "border-red-400" : ""}`}
            />
            {errors.phone ? (
              <p className="mt-1 text-xs text-red-600">{errors.phone}</p>
            ) : null}
          </div>

          <div className="flex items-center gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 cursor-pointer rounded-xl border border-gray-300 px-4 py-2 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 cursor-pointer rounded-xl bg-black px-4 py-2 font-semibold text-white transition-all active:scale-95 disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditUser;
