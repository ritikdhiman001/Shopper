const KEY = "shopper-recent-searches";
const MAX = 8;

const clean = (value) =>
  String(value ?? "")
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

const write = (list) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event("recent-searches-change"));
};

export const readRecentSearches = () => {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list
      .map(clean)
      .filter(Boolean)
      .slice(0, MAX);
  } catch {
    return [];
  }
};

export const addRecentSearch = (term) => {
  const value = clean(term);
  if (!value) return readRecentSearches();
  const current = readRecentSearches();
  const next = [
    value,
    ...current.filter((item) => item.toLowerCase() !== value.toLowerCase()),
  ].slice(0, MAX);
  write(next);
  return next;
};

export const removeRecentSearch = (term) => {
  const value = clean(term).toLowerCase();
  const next = readRecentSearches().filter(
    (item) => item.toLowerCase() !== value,
  );
  write(next);
  return next;
};

export const clearRecentSearches = () => {
  write([]);
  return [];
};
