/**
 * Country metadata for phone input and address country selection.
 *
 * Kept dependency-free so both the UI and `node --test` can import it. Dial
 * codes are international calling prefixes; `nationalLengths` are the valid
 * digit counts for the national number after any trunk prefix (leading 0) is
 * removed. `postal` is the validation pattern, or `null` where the country
 * does not use postal codes (a short free-form value is then accepted).
 */

export const DEFAULT_COUNTRY = "IN";

export const COUNTRIES = [
  { code: "IN", name: "India", dial: "+91", flag: "🇮🇳", nationalLengths: [10], postal: /^\d{6}$/, postalFormat: "6 digits" },
  { code: "US", name: "United States", dial: "+1", flag: "🇺🇸", nationalLengths: [10], postal: /^\d{5}(-\d{4})?$/, postalFormat: "5 or 5+4 digits" },
  { code: "GB", name: "United Kingdom", dial: "+44", flag: "🇬🇧", nationalLengths: [9, 10], postal: /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}$/, postalFormat: "e.g. SW1A 1AA" },
  { code: "CA", name: "Canada", dial: "+1", flag: "🇨🇦", nationalLengths: [10], postal: /^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/, postalFormat: "e.g. K1A 0B1" },
  { code: "AU", name: "Australia", dial: "+61", flag: "🇦🇺", nationalLengths: [9], postal: /^\d{4}$/, postalFormat: "4 digits" },
  { code: "AE", name: "United Arab Emirates", dial: "+971", flag: "🇦🇪", nationalLengths: [9], postal: null, postalFormat: "optional" },
  { code: "SG", name: "Singapore", dial: "+65", flag: "🇸🇬", nationalLengths: [8], postal: /^\d{6}$/, postalFormat: "6 digits" },
  { code: "NZ", name: "New Zealand", dial: "+64", flag: "🇳🇿", nationalLengths: [8, 9], postal: /^\d{4}$/, postalFormat: "4 digits" },
  { code: "DE", name: "Germany", dial: "+49", flag: "🇩🇪", nationalLengths: [10, 11], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "FR", name: "France", dial: "+33", flag: "🇫🇷", nationalLengths: [9], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "IT", name: "Italy", dial: "+39", flag: "🇮🇹", nationalLengths: [9, 10], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "ES", name: "Spain", dial: "+34", flag: "🇪🇸", nationalLengths: [9], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "NL", name: "Netherlands", dial: "+31", flag: "🇳🇱", nationalLengths: [9], postal: /^\d{4}\s?[A-Za-z]{2}$/, postalFormat: "e.g. 1234 AB" },
  { code: "IE", name: "Ireland", dial: "+353", flag: "🇮🇪", nationalLengths: [7, 9], postal: null, postalFormat: "optional Eircode" },
  { code: "ZA", name: "South Africa", dial: "+27", flag: "🇿🇦", nationalLengths: [9], postal: /^\d{4}$/, postalFormat: "4 digits" },
  { code: "BR", name: "Brazil", dial: "+55", flag: "🇧🇷", nationalLengths: [10, 11], postal: /^\d{5}-?\d{3}$/, postalFormat: "e.g. 12345-678" },
  { code: "JP", name: "Japan", dial: "+81", flag: "🇯🇵", nationalLengths: [10], postal: /^\d{3}-?\d{4}$/, postalFormat: "e.g. 123-4567" },
  { code: "CN", name: "China", dial: "+86", flag: "🇨🇳", nationalLengths: [11], postal: /^\d{6}$/, postalFormat: "6 digits" },
  { code: "HK", name: "Hong Kong", dial: "+852", flag: "🇭🇰", nationalLengths: [8], postal: null, postalFormat: "not used" },
  { code: "MY", name: "Malaysia", dial: "+60", flag: "🇲🇾", nationalLengths: [9, 10], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "SA", name: "Saudi Arabia", dial: "+966", flag: "🇸🇦", nationalLengths: [9], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "QA", name: "Qatar", dial: "+974", flag: "🇶🇦", nationalLengths: [8], postal: null, postalFormat: "not used" },
  { code: "KW", name: "Kuwait", dial: "+965", flag: "🇰🇼", nationalLengths: [8], postal: null, postalFormat: "not used" },
  { code: "OM", name: "Oman", dial: "+968", flag: "🇴🇲", nationalLengths: [8], postal: /^\d{3}$/, postalFormat: "3 digits" },
  { code: "BD", name: "Bangladesh", dial: "+880", flag: "🇧🇩", nationalLengths: [10], postal: /^\d{4}$/, postalFormat: "4 digits" },
  { code: "LK", name: "Sri Lanka", dial: "+94", flag: "🇱🇰", nationalLengths: [9], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "NP", name: "Nepal", dial: "+977", flag: "🇳🇵", nationalLengths: [10], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "PK", name: "Pakistan", dial: "+92", flag: "🇵🇰", nationalLengths: [10], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "ID", name: "Indonesia", dial: "+62", flag: "🇮🇩", nationalLengths: [9, 10, 11, 12], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "PH", name: "Philippines", dial: "+63", flag: "🇵🇭", nationalLengths: [10], postal: /^\d{4}$/, postalFormat: "4 digits" },
  { code: "TH", name: "Thailand", dial: "+66", flag: "🇹🇭", nationalLengths: [9], postal: /^\d{5}$/, postalFormat: "5 digits" },
  { code: "VN", name: "Vietnam", dial: "+84", flag: "🇻🇳", nationalLengths: [9, 10], postal: /^\d{5,6}$/, postalFormat: "5-6 digits" },
];

const BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]));

/** ISO-3166 alpha-2 codes, used by the address country selector. */
export const COUNTRY_CODES = COUNTRIES.map((country) => country.code);

/** Looks up a country by ISO code (case-insensitive). */
export const findCountry = (code) =>
  BY_CODE.get(String(code || "").toUpperCase()) || null;

/** Resolves the country a full E.164 number belongs to, by longest dial prefix. */
export const countryFromE164 = (value) => {
  const digits = String(value || "").trim();
  if (!digits.startsWith("+")) return null;
  const sorted = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
  return sorted.find((country) => digits.startsWith(country.dial)) || null;
};

/** Options shaped for the searchable select components. */
export const countryOptions = () =>
  COUNTRIES.map((country) => ({
    value: country.code,
    label: country.name,
    flag: country.flag,
    dial: country.dial,
    description: country.dial,
    keywords: `${country.name} ${country.code} ${country.dial}`,
  }));
