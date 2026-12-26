/**
 * Pure helpers for the customer profile page.
 *
 * These rules mirror `backend/src/lib/profile.js` so the browser can validate
 * a form before it is sent, but the server stays the authority — every field
 * is re-validated there. Keeping the helpers dependency-free means they can be
 * unit-tested under `node --test` without a DOM.
 */

import { DEFAULT_COUNTRY } from "./countries.js";
import {
  validateAddress,
  validateCountry,
  validateEmail,
  validateName,
  validatePhoneE164,
  validatePostal,
  validateRegion,
} from "./validation.js";

/** A blank address form. The country defaults to the shop's default. */
export const EMPTY_ADDRESS = {
  label: "Home",
  name: "",
  phone: "",
  address: "",
  country: DEFAULT_COUNTRY,
  state: "",
  city: "",
  area: "",
  landmark: "",
  zip: "",
  isDefault: false,
};

/** The maximum length of an address label. */
export const ADDRESS_LABEL_MAX = 40;

/** The maximum length of the optional area and landmark fields. */
export const ADDRESS_OPTIONAL_MAX = 120;

/** Turns a saved address into the shape the address form expects. */
export const addressToForm = (address = {}) => ({
  ...EMPTY_ADDRESS,
  ...address,
  label: address.label || "Home",
  area: address.area || "",
  landmark: address.landmark || "",
  isDefault: Boolean(address.isDefault),
});

/**
 * Builds the payload the API expects from the address form.
 *
 * Only the fields the server accepts are sent; the form's own flags (such as
 * `isDefault`) are handled separately by the caller.
 */
export const addressToPayload = (form = {}) => ({
  label: String(form.label || "").trim() || "Home",
  name: String(form.name || "").trim(),
  phone: String(form.phone || "").trim(),
  address: String(form.address || "").trim(),
  country: String(form.country || DEFAULT_COUNTRY).toUpperCase(),
  state: String(form.state || "").trim(),
  city: String(form.city || "").trim(),
  area: String(form.area || "").trim(),
  landmark: String(form.landmark || "").trim(),
  zip: String(form.zip || "").trim(),
});

/** Validates the address form and returns a map of field → error message. */
export const validateAddressForm = (form = {}) => {
  const errors = {};
  const label = String(form.label || "").trim();
  if (label.length > ADDRESS_LABEL_MAX) errors.label = "Label is too long";

  const nameError = validateName(form.name, { label: "Recipient name" });
  if (nameError) errors.name = nameError;

  const phoneError = validatePhoneE164(form.phone);
  if (phoneError) errors.phone = phoneError;

  const addressError = validateAddress(form.address);
  if (addressError) errors.address = addressError;

  const countryError = validateCountry(form.country);
  if (countryError) errors.country = countryError;

  const stateError = validateRegion(form.state, "State");
  if (stateError) errors.state = stateError;

  const cityError = validateRegion(form.city, "City");
  if (cityError) errors.city = cityError;

  if (String(form.area || "").length > ADDRESS_OPTIONAL_MAX) {
    errors.area = "Area is too long";
  }
  if (String(form.landmark || "").length > ADDRESS_OPTIONAL_MAX) {
    errors.landmark = "Landmark is too long";
  }

  const zipError = validatePostal(form.zip, form.country);
  if (zipError) errors.zip = zipError;

  return errors;
};

/** Validates the personal-information form and returns field → error. */
export const validateProfileForm = (form = {}) => {
  const errors = {};
  const nameError = validateName(form.name, { label: "Full name" });
  if (nameError) errors.name = nameError;

  const emailError = validateEmail(form.email);
  if (emailError) errors.email = emailError;

  const phoneError = validatePhoneE164(form.phone);
  if (phoneError) errors.phone = phoneError;

  return errors;
};

/** Validates the change-password form and returns field → error. */
export const validatePasswordForm = (form = {}) => {
  const errors = {};
  if (!form.currentPassword) {
    errors.currentPassword = "Enter your current password";
  }
  if (!form.newPassword) {
    errors.newPassword = "Enter a new password";
  } else if (form.newPassword.length < 6) {
    errors.newPassword = "New password must be at least 6 characters";
  }
  if (form.newPassword && form.newPassword === form.currentPassword) {
    errors.newPassword = "The new password must be different";
  }
  if (form.confirmPassword !== form.newPassword) {
    errors.confirmPassword = "Passwords do not match";
  }
  return errors;
};

/** Two-letter initials for the avatar fallback. */
export const profileInitials = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "?";

/** Formats the "member since" date for the profile header. */
export const memberSince = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

/** Formats a full calendar date, used for the last-updated timestamp. */
export const formatFullDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

/** Joins the saved address into the single line shown on the address card. */
export const formatAddressLine = (address = {}) =>
  [
    address.address,
    address.area,
    address.landmark,
    address.city,
    address.state,
    address.zip,
  ]
    .filter(Boolean)
    .join(", ");

/** True when the personal-information form differs from the saved profile. */
export const isProfileDirty = (form = {}, profile = {}) => {
  const same = (a, b) => String(a || "").trim() === String(b || "").trim();
  return (
    !same(form.name, profile.name) ||
    !same(form.email, profile.email) ||
    !same(form.phone, profile.phone)
  );
};

/**
 * The read-only account fields shown in the account section.
 *
 * These are never editable by the shopper — the id, the role and the join date
 * are decided by the server.
 */
export const accountSummary = (profile = {}) => [
  { label: "Account ID", value: profile.id || "—" },
  { label: "Account type", value: profile.role === "ADMIN" ? "Admin" : "Customer" },
  { label: "Member since", value: memberSince(profile.createdAt) || "—" },
  { label: "Last updated", value: formatFullDate(profile.updatedAt) || "—" },
];
