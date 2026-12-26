/**
 * Dynamic location data for the dependent address fields.
 *
 * The lists are loaded from the free, key-less CountriesNow API so the
 * dropdowns stay current instead of shipping a stale bundled dataset. Every
 * request is cached in memory, has a short timeout, and degrades gracefully:
 * when the service is unreachable the caller shows a manual text input, so a
 * shopper can always enter their own location.
 *
 * The pure helpers below (mapping, dependency resets, address composition) are
 * exported so they can be unit-tested without the network.
 */

const API_BASE = "https://countriesnow.space/api/v0.1";
const REQUEST_TIMEOUT_MS = 6000;

const statesCache = new Map();
const citiesCache = new Map();

const fetchJson = async (path) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const cleanName = (value) =>
  typeof value === "string" ? value.trim() : String(value ?? "").trim();

const uniqueSorted = (values) => {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const name = cleanName(value);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    result.push(name);
  }
  return result.sort((a, b) => a.localeCompare(b));
};

/** Maps the states endpoint payload to a sorted list of state names. */
export const mapStates = (payload) => {
  const states = payload?.data?.states;
  if (!Array.isArray(states)) return [];
  return uniqueSorted(
    states.map((state) => (typeof state === "string" ? state : state?.name)),
  );
};

/** Maps the cities endpoint payload to a sorted list of city names. */
export const mapCities = (payload) => {
  const cities = payload?.data;
  if (!Array.isArray(cities)) return [];
  return uniqueSorted(
    cities.map((city) => (typeof city === "string" ? city : city?.name)),
  );
};

/**
 * Turns location names into options for the searchable dropdown.
 *
 * Blank or missing names are skipped so a hole in the location service's
 * response can never reach a dropdown option.
 */
export const toLocationOptions = (names = []) =>
  (Array.isArray(names) ? names : [])
    .map((name) => (typeof name === "string" ? name.trim() : ""))
    .filter(Boolean)
    .map((name) => ({ value: name, label: name }));

/** Loads (and caches) the states for a country name. Returns [] on failure. */
export const loadStates = async (countryName) => {
  const country = cleanName(countryName);
  if (!country) return [];
  const key = country.toLowerCase();
  if (statesCache.has(key)) return statesCache.get(key);

  const payload = await fetchJson(
    `/countries/states/q?country=${encodeURIComponent(country)}`,
  );
  const states = mapStates(payload);
  // Only cache a successful lookup so a temporary outage can retry later.
  if (states.length) statesCache.set(key, states);
  return states;
};

/** Loads (and caches) the cities for a country + state. Returns [] on failure. */
export const loadCities = async (countryName, stateName) => {
  const country = cleanName(countryName);
  const state = cleanName(stateName);
  if (!country || !state) return [];
  const key = `${country.toLowerCase()}::${state.toLowerCase()}`;
  if (citiesCache.has(key)) return citiesCache.get(key);

  const payload = await fetchJson(
    `/countries/state/cities/q?country=${encodeURIComponent(
      country,
    )}&state=${encodeURIComponent(state)}`,
  );
  const cities = mapCities(payload);
  if (cities.length) citiesCache.set(key, cities);
  return cities;
};

/** Clears any memoised lists (used by tests). */
export const clearLocationCache = () => {
  statesCache.clear();
  citiesCache.clear();
};

/** Fields that must reset when the country changes. */
export const RESET_ON_COUNTRY = {
  state: "",
  city: "",
  area: "",
  landmark: "",
  zip: "",
};
/** Fields that must reset when the state changes. */
export const RESET_ON_STATE = { city: "", area: "", landmark: "" };
/** Fields that must reset when the city changes. */
export const RESET_ON_CITY = { area: "", landmark: "" };

/**
 * Builds the form patch for a location field change, clearing every field that
 * depends on it so a stale child value can never survive a parent change.
 */
export const applyLocationChange = (field, value) => {
  if (field === "country") return { country: value, ...RESET_ON_COUNTRY };
  if (field === "state") return { state: value, ...RESET_ON_STATE };
  if (field === "city") return { city: value, ...RESET_ON_CITY };
  return { [field]: value };
};

/**
 * Joins the free-text parts of an address into the single line the API stores,
 * so area and landmark are persisted without changing the backend contract.
 */
export const composeAddress = ({ address, area, landmark } = {}) =>
  [address, area, landmark]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(", ");
