/**
 * Shared styling for every dropdown in the shop.
 *
 * All dropdowns — the searchable one and the plain one — use the same tokens,
 * so a menu opens, slides and closes the same way everywhere. The motion is a
 * short fade plus a small rise; nothing bounces, so it stays calm on a phone.
 */

/**
 * The panel that holds the option list.
 *
 * The panel is positioned with `fixed` coordinates that are measured against
 * the trigger, so it is never cut off by a scrolling table or a card with
 * `overflow-hidden` above it.
 */
export const DROPDOWN_PANEL_BASE =
  "fixed z-[90] w-max overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none";

/**
 * The panel state for a given animation state.
 *
 * @param {"open" | "closed" | "closing"} state
 * @param {boolean} [flipped] whether the panel opens upwards
 * @returns {string}
 */
export const dropdownPanelState = (state, flipped = false) => {
  // The origin classes are written out in full: Tailwind only generates the
  // utilities it can see as whole strings in the source.
  const origin = flipped ? "origin-bottom" : "origin-top";
  if (state === "open") {
    return `pointer-events-auto ${origin} scale-100 opacity-100`;
  }
  return `pointer-events-none ${origin} scale-[0.98] opacity-0 ${
    flipped ? "translate-y-1" : "-translate-y-1"
  }`;
};

/** The chevron in the trigger. */
export const dropdownChevronState = (open) =>
  `h-4 w-4 shrink-0 text-faint transition-transform duration-200 motion-reduce:transition-none ${
    open ? "rotate-180" : ""
  }`;

/**
 * One option row.
 *
 * The hover and keyboard-active treatments are the same, so moving the mouse
 * and moving the keyboard both highlight the same row.
 */
export const dropdownOptionClass = (isActive) =>
  `flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-[background-color,color,transform] duration-150 ease-out motion-reduce:transition-none ${
    isActive
      ? "bg-mist text-ink"
      : "text-ink-soft hover:bg-mist/70 hover:text-ink"
  }`;

/** The search row at the top of a searchable panel. */
export const DROPDOWN_SEARCH_CLASS =
  "h-8 w-full rounded-md bg-transparent text-sm text-ink outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-brand/40";
