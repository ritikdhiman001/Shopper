/**
 * Helpers for dropdown option lists.
 *
 * A dropdown can be handed options from several places: a bundled list, a
 * live location service, or an API response. Any of them may contain an
 * entry that is missing, null, or not an object at all. Reading `option.label`
 * on such an entry throws and takes the whole page down, so the list is
 * normalised first: every option is guaranteed to have a usable value and
 * label, and unusable entries are dropped.
 *
 * Kept dependency-free so it can be unit-tested without a DOM.
 */

/** True when the value can be used as a dropdown option. */
const isOption = (option) =>
  option !== null && typeof option === "object" && !Array.isArray(option);

/**
 * Normalises a list of dropdown options.
 *
 * @param {Array} options the raw list, which may be null or contain holes
 * @returns {Array} options that always have a string `value` and `label`
 */
export const normaliseOptions = (options) =>
  (Array.isArray(options) ? options : [])
    .filter(isOption)
    .map((option) => ({
      ...option,
      value: option.value ?? "",
      label: option.label ?? String(option.value ?? ""),
    }))
    .filter((option) => option.label !== "" || option.value !== "");

/**
 * The label shown for a value that is not one of the options.
 *
 * A country or state that is not in the bundled list still has to be shown,
 * otherwise the shopper cannot see what is currently selected.
 */
export const fallbackLabel = (value) =>
  value === null || value === undefined || value === ""
    ? ""
    : String(value);
