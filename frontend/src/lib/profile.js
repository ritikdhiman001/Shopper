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

/**
 * Normalises anything the API or a caller may hand us into a plain object.
 *
 * `null` is a legal value in several places — an empty address list, a
 * missing profile, an address the server returned as null — and a default
 * parameter only covers `undefined`. This helper is the single place where
 * that difference is handled, so no helper below has to guard twice.
 */
export const asRecord = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

/** Keeps only the usable objects from a list the API returned. */
export const asRecordList = (value) =>
  Array.isArray(value)
    ? value.filter((item) => item && typeof item === "object")
    : [];

/**
 * Normalises the payload of `GET /api/profile`.
 *
 * The response carries the shopper's profile and their address book. Either
 * may be missing or malformed, so both are normalised here — the page then
 * works with a complete profile object and a list of address objects, and
 * never has to guard a field that the API did not send.
 */
export const normaliseProfileResponse = (payload) => ({
  profile: asRecord(payload?.profile),
  addresses: asRecordList(payload?.addresses),
});

/** Turns a saved address into the shape the address form expects. */
export const addressToForm = (address) => {
  const source = asRecord(address);
  return {
    ...EMPTY_ADDRESS,
    ...source,
    label: source.label || "Home",
    name: source.name || "",
    phone: source.phone || "",
    address: source.address || "",
    country: source.country || DEFAULT_COUNTRY,
    state: source.state || "",
    city: source.city || "",
    area: source.area || "",
    landmark: source.landmark || "",
    zip: source.zip || "",
    isDefault: Boolean(source.isDefault),
  };
};

/**
 * Builds the payload the API expects from the address form.
 *
 * Only the fields the server accepts are sent; the form's own flags (such as
 * `isDefault`) are handled separately by the caller.
 */
export const addressToPayload = (form) => {
  const source = asRecord(form);
  return {
    label: String(source.label || "").trim() || "Home",
    name: String(source.name || "").trim(),
    phone: String(source.phone || "").trim(),
    address: String(source.address || "").trim(),
    country: String(source.country || DEFAULT_COUNTRY).toUpperCase(),
    state: String(source.state || "").trim(),
    city: String(source.city || "").trim(),
    area: String(source.area || "").trim(),
    landmark: String(source.landmark || "").trim(),
    zip: String(source.zip || "").trim(),
  };
};

/** Validates the address form and returns a map of field → error message. */
export const validateAddressForm = (form) => {
  const source = asRecord(form);
  const errors = {};
  const label = String(source.label || "").trim();
  if (label.length > ADDRESS_LABEL_MAX) errors.label = "Label is too long";

  const nameError = validateName(source.name, { label: "Recipient name" });
  if (nameError) errors.name = nameError;

  const phoneError = validatePhoneE164(source.phone);
  if (phoneError) errors.phone = phoneError;

  const addressError = validateAddress(source.address);
  if (addressError) errors.address = addressError;

  const countryError = validateCountry(source.country);
  if (countryError) errors.country = countryError;

  const stateError = validateRegion(source.state, "State");
  if (stateError) errors.state = stateError;

  const cityError = validateRegion(source.city, "City");
  if (cityError) errors.city = cityError;

  if (String(source.area || "").length > ADDRESS_OPTIONAL_MAX) {
    errors.area = "Area is too long";
  }
  if (String(source.landmark || "").length > ADDRESS_OPTIONAL_MAX) {
    errors.landmark = "Landmark is too long";
  }

  const zipError = validatePostal(source.zip, source.country);
  if (zipError) errors.zip = zipError;

  return errors;
};

/** Validates the personal-information form and returns field → error. */
export const validateProfileForm = (form) => {
  const source = asRecord(form);
  const errors = {};
  const nameError = validateName(source.name, { label: "Full name" });
  if (nameError) errors.name = nameError;

  const emailError = validateEmail(source.email);
  if (emailError) errors.email = emailError;

  const phoneError = validatePhoneE164(source.phone);
  if (phoneError) errors.phone = phoneError;

  return errors;
};

/** Validates the change-password form and returns field → error. */
export const validatePasswordForm = (form) => {
  const source = asRecord(form);
  const errors = {};
  if (!source.currentPassword) {
    errors.currentPassword = "Enter your current password";
  }
  if (!source.newPassword) {
    errors.newPassword = "Enter a new password";
  } else if (source.newPassword.length < 6) {
    errors.newPassword = "New password must be at least 6 characters";
  }
  if (source.newPassword && source.newPassword === source.currentPassword) {
    errors.newPassword = "The new password must be different";
  }
  if (source.confirmPassword !== source.newPassword) {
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
export const formatAddressLine = (address) => {
  const source = asRecord(address);
  return [
    source.address,
    source.area,
    source.landmark,
    source.city,
    source.state,
    source.zip,
  ]
    .filter(Boolean)
    .join(", ");
};

/** True when the personal-information form differs from the saved profile. */
export const isProfileDirty = (form, profile) => {
  const source = asRecord(form);
  const saved = asRecord(profile);
  const same = (a, b) => String(a || "").trim() === String(b || "").trim();
  return (
    !same(source.name, saved.name) ||
    !same(source.email, saved.email) ||
    !same(source.phone, saved.phone)
  );
};

/**
 * The read-only account fields shown in the account section.
 *
 * These are never editable by the shopper — the id, the role and the join date
 * are decided by the server.
 */
export const accountSummary = (profile) => {
  const source = asRecord(profile);
  return [
    { label: "Account ID", value: source.id || "—" },
    {
      label: "Account type",
      value: source.role === "ADMIN" ? "Admin" : "Customer",
    },
    { label: "Member since", value: memberSince(source.createdAt) || "—" },
    { label: "Last updated", value: formatFullDate(source.updatedAt) || "—" },
  ];
};
