/**
 * Server-side validation for customer-supplied contact and delivery fields.
 *
 * The browser validates the same rules before submitting, but the API can
 * never trust that: a request crafted directly against the endpoint must still
 * be refused. This module is dependency-free so it can be unit-tested without
 * a database.
 *
 * Every `validate*` function returns an empty string when the value is valid,
 * or a friendly error message when it is not. `normalise*` helpers return the
 * canonical value that gets stored.
 */

const toText = (value) => String(value ?? "").trim();

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** International phone number in E.164 form, e.g. +919876543210. */
export const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

/** A national number with no country prefix (legacy records). */
const NATIONAL_PATTERN = /^\d{7,15}$/;

/**
 * Country metadata used for phone/postal validation.
 *
 * `nationalLengths` lists the valid national-number digit counts after the
 * dial code (and after a trunk prefix is removed). `postal` is the validation
 * pattern, or `null` for countries without a meaningful postal code.
 */
export const COUNTRIES = {
  IN: { name: "India", dial: "+91", nationalLengths: [10], postal: /^\d{6}$/ },
  US: {
    name: "United States",
    dial: "+1",
    nationalLengths: [10],
    postal: /^\d{5}(-\d{4})?$/,
  },
  GB: {
    name: "United Kingdom",
    dial: "+44",
    nationalLengths: [9, 10],
    postal: /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}$/,
  },
  CA: {
    name: "Canada",
    dial: "+1",
    nationalLengths: [10],
    postal: /^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/,
  },
  AU: {
    name: "Australia",
    dial: "+61",
    nationalLengths: [9],
    postal: /^\d{4}$/,
  },
  AE: {
    name: "United Arab Emirates",
    dial: "+971",
    nationalLengths: [9],
    postal: null,
  },
  SG: {
    name: "Singapore",
    dial: "+65",
    nationalLengths: [8],
    postal: /^\d{6}$/,
  },
  NZ: {
    name: "New Zealand",
    dial: "+64",
    nationalLengths: [8, 9],
    postal: /^\d{4}$/,
  },
  DE: {
    name: "Germany",
    dial: "+49",
    nationalLengths: [10, 11],
    postal: /^\d{5}$/,
  },
  FR: {
    name: "France",
    dial: "+33",
    nationalLengths: [9],
    postal: /^\d{5}$/,
  },
  IT: {
    name: "Italy",
    dial: "+39",
    nationalLengths: [9, 10],
    postal: /^\d{5}$/,
  },
  ES: {
    name: "Spain",
    dial: "+34",
    nationalLengths: [9],
    postal: /^\d{5}$/,
  },
  NL: {
    name: "Netherlands",
    dial: "+31",
    nationalLengths: [9],
    postal: /^\d{4}\s?[A-Za-z]{2}$/,
  },
  IE: {
    name: "Ireland",
    dial: "+353",
    nationalLengths: [7, 9],
    postal: null,
  },
  ZA: {
    name: "South Africa",
    dial: "+27",
    nationalLengths: [9],
    postal: /^\d{4}$/,
  },
  BR: {
    name: "Brazil",
    dial: "+55",
    nationalLengths: [10, 11],
    postal: /^\d{5}-?\d{3}$/,
  },
  JP: {
    name: "Japan",
    dial: "+81",
    nationalLengths: [10],
    postal: /^\d{3}-?\d{4}$/,
  },
  CN: {
    name: "China",
    dial: "+86",
    nationalLengths: [11],
    postal: /^\d{6}$/,
  },
  HK: {
    name: "Hong Kong",
    dial: "+852",
    nationalLengths: [8],
    postal: null,
  },
  MY: {
    name: "Malaysia",
    dial: "+60",
    nationalLengths: [9, 10],
    postal: /^\d{5}$/,
  },
  SA: {
    name: "Saudi Arabia",
    dial: "+966",
    nationalLengths: [9],
    postal: /^\d{5}$/,
  },
  QA: {
    name: "Qatar",
    dial: "+974",
    nationalLengths: [8],
    postal: null,
  },
  KW: {
    name: "Kuwait",
    dial: "+965",
    nationalLengths: [8],
    postal: null,
  },
  OM: {
    name: "Oman",
    dial: "+968",
    nationalLengths: [8],
    postal: /^\d{3}$/,
  },
  BD: {
    name: "Bangladesh",
    dial: "+880",
    nationalLengths: [10],
    postal: /^\d{4}$/,
  },
  LK: {
    name: "Sri Lanka",
    dial: "+94",
    nationalLengths: [9],
    postal: /^\d{5}$/,
  },
  NP: {
    name: "Nepal",
    dial: "+977",
    nationalLengths: [10],
    postal: /^\d{5}$/,
  },
  PK: {
    name: "Pakistan",
    dial: "+92",
    nationalLengths: [10],
    postal: /^\d{5}$/,
  },
  ID: {
    name: "Indonesia",
    dial: "+62",
    nationalLengths: [9, 10, 11, 12],
    postal: /^\d{5}$/,
  },
  PH: {
    name: "Philippines",
    dial: "+63",
    nationalLengths: [10],
    postal: /^\d{4}$/,
  },
  TH: {
    name: "Thailand",
    dial: "+66",
    nationalLengths: [9],
    postal: /^\d{5}$/,
  },
  VN: {
    name: "Vietnam",
    dial: "+84",
    nationalLengths: [9, 10],
    postal: /^\d{5,6}$/,
  },
};

export const COUNTRY_CODES = Object.keys(COUNTRIES);

const DIAL_CODES = Object.entries(COUNTRIES)
  .map(([code, country]) => ({ code, dial: country.dial }))
  .sort((a, b) => b.dial.length - a.dial.length);

/** Finds the country whose dial code prefixes an E.164 number. */
const countryFromE164 = (value) =>
  DIAL_CODES.find(({ dial }) => String(value).startsWith(dial)) || null;

export const normaliseName = (value) => toText(value).replace(/\s+/g, " ");

export const normaliseEmail = (value) => toText(value).toLowerCase();

export const normaliseCountry = (value) => toText(value).toUpperCase();

/** Strips formatting characters from a phone number. */
export const normalisePhone = (value) => toText(value).replace(/[\s()\-.]/g, "");

export const validateName = (
  value,
  { label = "Name", min = 2, max = 120 } = {},
) => {
  const name = normaliseName(value);
  if (!name) return `${label} is required`;
  if (name.length < min) return `${label} is too short`;
  if (name.length > max) return `${label} is too long`;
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
  if (address.length > max) return `${label} is too long`;
  if (!/[A-Za-z\u00C0-\u024F]/.test(address)) {
    return `Enter a valid ${label.toLowerCase()}`;
  }
  return "";
};

/**
 * Validates a short required region field such as state, city or area.
 */
export const validateRegion = (value, label = "Field", { max = 120 } = {}) => {
  const text = toText(value);
  if (!text) return `${label} is required`;
  if (text.length > max) return `${label} is too long`;
  return "";
};

/**
 * Validates a phone number. Accepts either a full E.164 number (recommended)
 * or a legacy national number. Per-country national lengths are enforced when
 * the country can be inferred from the dial code.
 */
export const validatePhone = (value) => {
  const phone = normalisePhone(value);
  if (!phone) return "Phone number is required";

  if (phone.startsWith("+")) {
    if (!E164_PATTERN.test(phone)) return "Enter a valid phone number";
    const match = countryFromE164(phone);
    if (match) {
      const national = phone.slice(match.dial.length);
      const lengths = COUNTRIES[match.code].nationalLengths;
      if (lengths && !lengths.includes(national.length)) {
        return `${COUNTRIES[match.code].name} phone numbers have ${lengths.join(
          " or ",
        )} digits`;
      }
    }
    return "";
  }

  // Legacy national number without a country prefix.
  if (!NATIONAL_PATTERN.test(phone)) return "Enter a valid phone number";
  return "";
};

export const validateCountry = (value) => {
  const code = normaliseCountry(value);
  if (!code) return "Country is required";
  if (!COUNTRY_CODES.includes(code)) return "Select a valid country";
  return "";
};

/** Validates a postal/zip code, optionally against a country's format. */
export const validatePostal = (value, countryCode) => {
  const text = toText(value);
  if (!text) return "Postal code is required";
  if (text.length > 12) return "Postal code is too long";

  const country = COUNTRIES[normaliseCountry(countryCode)];
  if (!country || !country.postal) return "";
  if (!country.postal.test(text)) {
    return `Enter a valid ${country.name} postal code`;
  }
  return "";
};

/**
 * Validates the optional delivery block on a checkout.
 *
 * Only fields that are present are checked, so a partial delivery save is not
 * rejected — but a supplied phone, country or postal code must be well formed.
 */
export const validateDelivery = (delivery = {}) => {
  const phone = toText(delivery.phone);
  if (phone) {
    const error = validatePhone(phone);
    if (error) return error;
  }

  const country = normaliseCountry(delivery.country);
  if (country) {
    const error = validateCountry(country);
    if (error) return error;
  }

  const zip = toText(delivery.zip);
  if (zip) {
    const error = validatePostal(zip, country || "IN");
    if (error) return error;
  }

  return "";
};
