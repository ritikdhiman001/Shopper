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
      : "text-ink-soft hover:translate-x-0.5 hover:bg-mist/70 hover:text-ink"
  }`;

/** The search row at the top of a searchable panel. */
export const DROPDOWN_SEARCH_CLASS =
  "h-8 w-full rounded-md bg-transparent text-sm text-ink outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-brand/40";

/**
 * The shared look of a dropdown trigger.
 *
 * The border never changes colour — not on hover, not on focus. Focus is
 * shown with a soft ring instead, so the control never resizes and the
 * outline stays legible in both themes.
 */
export const DROPDOWN_TRIGGER_CLASS =
  "flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-left text-sm text-ink outline-none transition-shadow duration-200 ease-out focus-visible:ring-2 focus-visible:ring-brand/60 motion-reduce:transition-none disabled:cursor-not-allowed disabled:bg-mist disabled:text-faint";

/**
 * One row inside a menu (the account menu, the notification popover).
 *
 * Hover and keyboard focus use the same treatment, so the mouse and the
 * keyboard always agree on which row is highlighted.
 */
export const DROPDOWN_MENU_ITEM_CLASS =
  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-ink outline-none transition-[background-color,color] duration-150 ease-out hover:bg-mist focus-visible:bg-mist focus-visible:ring-2 focus-visible:ring-brand/60 motion-reduce:transition-none";

/** A menu row that leaves the shop, such as Logout. */
export const DROPDOWN_MENU_DANGER_CLASS =
  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 outline-none transition-[background-color,color] duration-150 ease-out hover:bg-red-500/10 focus-visible:bg-red-500/10 focus-visible:ring-2 focus-visible:ring-red-500/40 motion-reduce:transition-none";

/**
 * The wrapper of a collapsible region.
 *
 * `grid-template-rows` is animated from `0fr` to `1fr`, which gives a smooth
 * height transition for content of any height — no measuring in JavaScript.
 */
export const COLLAPSE_WRAPPER_CLASS =
  "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none";

/**
 * The rows of a collapsible region.
 *
 * @param {boolean} open
 * @returns {string}
 */
export const collapseRowsClass = (open) =>
  open ? "grid-rows-[1fr]" : "grid-rows-[0fr]";

/** The inner wrapper that clips a collapsible region. */
export const COLLAPSE_CONTENT_CLASS = "min-h-0 overflow-hidden";
