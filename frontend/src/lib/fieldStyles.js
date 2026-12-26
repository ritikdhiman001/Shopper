/**
 * The shared look of every form field.
 *
 * A field keeps one border colour at all times. Focus is shown with a soft
 * ring instead of a border swap, so nothing reflows and the outline stays
 * legible in both themes.
 */

/** The focus ring every field uses. */
export const FIELD_FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60";

/**
 * The border tone of a field.
 *
 * A field that failed validation is the only case where the border changes,
 * and it always changes the same way. The `!` keeps the tone from being
 * overridden by the shared `border-line` class.
 *
 * @param {boolean} hasError
 * @returns {string}
 */
export const fieldBorderTone = (hasError) =>
  hasError ? "!border-red-400" : "border-line";
