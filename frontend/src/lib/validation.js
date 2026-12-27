import {
  DEFAULT_COUNTRY,
  findCountry,
  countryFromE164,
  COUNTRY_CODES,
} from "./countries.js";

/**
 * Shared, dependency-free validation helpers used by every form.
 *
 * Each `validate*` function returns an empty string when the value is valid,
 * or a friendly error message when it is not. `normalise*` functions return
 * the canonical stored value. Keeping these pure means the same rules are
 * unit-tested under `node --test` without a DOM.
 */

const toText = (value) => String(value ?? "").trim();

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trims and collapses internal whitespace in a person's name. */
export const normaliseName = (value) =>
  toText(value).replace(/\s+/g, " ");

/** Trims and lowercases an email for storage and comparison. */
export const normaliseEmail = (value) => toText(value).toLowerCase();

export const validateName = (
  value,
  { label = "Full name", min = 2, max = 80 } = {},
) => {
  const name = normaliseName(value);
  if (!name) return `${label} is required`;
  if (name.length < min) return `${label} must be at least ${min} characters`;
  if (name.length > max) return `${label} must be at most ${max} characters`;
  if (!/[A-Za-z\u00C0-\u024F]/.test(name)) {
    return `${label} must contain letters`;
  }
  return "";
};

export const validateEmail = (value) => {
  const email = normaliseEmail(value);
  if (!email) return "Email is required";
  if (email.length > 254) return "Email is too long";
  if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address";
  return "";
};

export const validateAddress = (
  value,
  { label = "Address", min = 5, max = 200 } = {},
) => {
  const address = toText(value);
  if (!address) return `${label} is required`;
  if (address.length < min) return `${label} is too short`;
  if (address.length > max) return `${label} must be at most ${max} characters`;
  if (!/[A-Za-z\u00C0-\u024F]/.test(address)) {
    return `Enter a valid ${label.toLowerCase()}`;
  }
  return "";
};

/** A short required field such as city or state. */
export const validateRegion = (value, label) => {
  const text = toText(value);
  if (!text) return `${label} is required`;
  if (text.length > 120) return `${label} is too long`;
  return "";
};

/** Strips formatting characters and any international prefix digits. */
export const normalisePhoneNational = (national, dial = "") => {
  let digits = String(national ?? "").replace(/[^\d]/g, "");
  // Remove a trunk prefix (leading 0) except for NANP numbers (+1).
  if (digits.startsWith("0") && dial !== "+1") {
    digits = digits.replace(/^0+/, "");
  }
  return digits;
};

export const buildE164 = (countryCode, national) => {
  const country = findCountry(countryCode) || findCountry(DEFAULT_COUNTRY);
  const dialDigits = country.dial.replace(/[^\d]/g, "");
  const digits = normalisePhoneNational(national, country.dial);
  return digits ? `+${dialDigits}${digits}` : "";
};

export const validatePhoneNational = (national, countryCode) => {
  const country = findCountry(countryCode) || findCountry(DEFAULT_COUNTRY);
  const digits = normalisePhoneNational(national, country.dial);
  if (!digits) return "Phone number is required";
  if (country.nationalLengths && !country.nationalLengths.includes(digits.length)) {
    const expected = country.nationalLengths.join(" or ");
    return `${country.name} phone numbers have ${expected} digits`;
  }
  if (digits.length < 6 || digits.length > 15) {
    return "Enter a valid phone number";
  }
  return "";
};

/** Validates a stored phone, with or without a leading `+` and spaces. */
export const validatePhoneE164 = (value) => {
  const raw = toText(value);
  if (!raw) return "Phone number is required";
  const cleaned = raw.replace(/[\s()\-.]/g, "");
  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    return "Enter a valid phone number";
  }
  return "";
};

/**
 * Normalises a phone into E.164. Accepts either a full number (keeps the `+`)
 * or a national number plus a country code.
 */
export const normalisePhone = (value, countryCode = DEFAULT_COUNTRY) => {
  const raw = toText(value);
  if (!raw) return { value: "", error: "Phone number is required" };

  if (raw.startsWith("+")) {
    const cleaned = raw.replace(/[\s()\-.]/g, "");
    const error = validatePhoneE164(cleaned);
    return { value: error ? "" : cleaned, error };
  }

  const country = findCountry(countryCode) || findCountry(DEFAULT_COUNTRY);
  const error = validatePhoneNational(raw, country.code);
  return { value: error ? "" : buildE164(country.code, raw), error };
};

export const validatePostal = (value, countryCode = DEFAULT_COUNTRY) => {
  const text = toText(value);
  const country = findCountry(countryCode);
  if (!text) return "Postal code is required";
  if (text.length > 12) return "Postal code is too long";
  if (!country || !country.postal) return "";
  if (!country.postal.test(text)) {
    return `Enter a valid ${country.name} postal code (${country.postalFormat})`;
  }
  return "";
};

export const validateCountry = (code) => {
  const value = toText(code).toUpperCase();
  if (!value) return "Country is required";
  if (!COUNTRY_CODES.includes(value)) return "Select a valid country";
  return "";
};

/** Returns the country a stored phone number most likely belongs to. */
export const countryForPhone = (value, fallback = DEFAULT_COUNTRY) =>
  countryFromE164(value)?.code || findCountry(fallback)?.code || DEFAULT_COUNTRY;

/** Splits a stored phone into `{ country, national }` for the phone input. */
export const splitPhone = (value, fallback = DEFAULT_COUNTRY) => {
  const raw = toText(value);
  const country = countryFromE164(raw) || findCountry(fallback) || findCountry(DEFAULT_COUNTRY);
  let national = raw;
  if (raw.startsWith("+")) {
    national = raw.slice(country.dial.length);
  }
  return {
    country: country.code,
    national: national.replace(/[^\d]/g, ""),
  };
};
