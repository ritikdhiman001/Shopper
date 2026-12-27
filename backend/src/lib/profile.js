import {
  normaliseCountry,
  normaliseEmail,
  normaliseName,
  normalisePhone,
  validateAddress,
  validateCountry,
  validateEmail,
  validateName,
  validatePhone,
  validatePostal,
  validateRegion,
} from "./validation.js";

/**
 * Pure helpers for the customer profile. Keeping the field selection and
 * validation here (rather than inside the controller) means the API's rules
 * can be unit-tested without a database, and guarantees that only the fields a
 * shopper is allowed to change are ever passed to Prisma.
 */

const toText = (value) => String(value ?? "").trim();

/**
 * Only these fields may be changed through the self-service profile endpoint.
 * `id`, `role`, `password`, `createdAt` and `avatarUrl` are deliberately
 * absent — the first three are protected, the avatar has its own endpoint.
 */
export const EDITABLE_PROFILE_FIELDS = ["name", "email", "phone"];

/** Validates an editable profile payload and returns canonical values. */
export const validateProfileInput = (input = {}) => {
  const values = {
    name: normaliseName(input.name),
    email: normaliseEmail(input.email),
    phone: normalisePhone(input.phone),
  };

  const errors = {};
  const nameError = validateName(values.name);
  if (nameError) errors.name = nameError;

  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;

  const phoneError = validatePhone(values.phone);
  if (phoneError) errors.phone = phoneError;

  return { values, errors, valid: Object.keys(errors).length === 0 };
};

const OPTIONAL_MAX = 120;

/** Validates a saved address payload and returns canonical values. */
export const validateAddressInput = (input = {}) => {
  const country = normaliseCountry(input.country);
  const values = {
    label: toText(input.label) || "Home",
    name: normaliseName(input.name),
    phone: normalisePhone(input.phone),
    address: toText(input.address),
    country,
    state: toText(input.state),
    city: toText(input.city),
    area: toText(input.area),
    landmark: toText(input.landmark),
    zip: toText(input.zip),
  };

  const errors = {};

  if (values.label.length > 40) errors.label = "Label is too long";

  const nameError = validateName(values.name);
  if (nameError) errors.name = nameError;

  const phoneError = validatePhone(values.phone);
  if (phoneError) errors.phone = phoneError;

  const addressError = validateAddress(values.address);
  if (addressError) errors.address = addressError;

  const countryError = validateCountry(values.country);
  if (countryError) errors.country = countryError;

  const stateError = validateRegion(values.state, "State");
  if (stateError) errors.state = stateError;

  const cityError = validateRegion(values.city, "City");
  if (cityError) errors.city = cityError;

  if (values.area.length > OPTIONAL_MAX) errors.area = "Area is too long";
  if (values.landmark.length > OPTIONAL_MAX) {
    errors.landmark = "Landmark is too long";
  }

  const zipError = validatePostal(values.zip, values.country);
  if (zipError) errors.zip = zipError;

  return { values, errors, valid: Object.keys(errors).length === 0 };
};

/** The public shape of a customer's own profile. Never includes the password. */
export const serialiseProfile = (user = {}) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  address: user.address ?? "",
  avatarUrl: user.avatarUrl ?? null,
  role: user.role,
  createdAt: user.createdAt ?? null,
  updatedAt: user.updatedAt ?? null,
});

/** The public shape of a saved address. */
export const serialiseAddress = (address = {}) => ({
  id: address.id,
  label: address.label,
  name: address.name,
  phone: address.phone,
  address: address.address,
  country: address.country,
  state: address.state,
  city: address.city,
  area: address.area ?? "",
  landmark: address.landmark ?? "",
  zip: address.zip,
  isDefault: Boolean(address.isDefault),
  createdAt: address.createdAt ?? null,
  updatedAt: address.updatedAt ?? null,
});

/** A compact default-address summary for the checkout/profile header. */
export const summariseAddress = (address) => {
  if (!address) return "";
  return [
    address.address,
    address.area,
    address.landmark,
    address.city,
    address.state,
    address.zip,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
};
