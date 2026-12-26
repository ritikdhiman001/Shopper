import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import useDropdown from "../../hooks/useDropdown";
import {
  DROPDOWN_PANEL_BASE,
  DROPDOWN_SEARCH_CLASS,
  dropdownChevronState,
  dropdownOptionClass,
  dropdownPanelState,
} from "../../lib/dropdownStyles";
import { fallbackLabel, normaliseOptions } from "../../lib/options.js";

/**
 * Accessible, animated searchable dropdown used for country selection and the
 * phone dial-code picker.
 *
 * - Keyboard: Enter/Space/ArrowDown open, ArrowUp/Down move, Home/End jump,
 *   Enter select, Escape close (focus returns to the trigger), Tab closes.
 * - ARIA: trigger is a `combobox` with `aria-expanded`/`aria-controls`; the
 *   popup is a `listbox` of `option`s with `aria-selected` and `aria-activedescendant`.
 * - Outside click closes. The panel fades and slides in and out, and the
 *   reduced-motion rules defined globally turn the animation off.
 */
/**
 * Normalises the option list.
 *
 * A dropdown may be handed a value that is missing, null, or not an object at
 * all — an API response that lost a row, a location service that returned a
 * hole in its list. Those entries are dropped rather than allowed to throw
 * when their `label` is read, and every option is guaranteed to have a usable
 * label and value.
 */
export default function SearchableSelect({
  id,
  options = [],
  value,
  onChange,
  ariaLabel = "Select an option",
  placeholder = "Select",
  searchPlaceholder = "Search…",
  disabled = false,
  loading = false,
  allowCustom = false,
  customOptionLabel,
  emptyText = "No matches",
  className = "",
  buttonClassName = "",
  panelClassName = "",
  panelMinWidth = 0,
  align = "left",
  renderValue,
  renderOption,
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const {
    open,
    mounted,
    position,
    openDropdown,
    closeDropdown,
    toggleDropdown,
    containerRef,
    triggerRef,
    panelRef,
  } = useDropdown({ minPanelWidth: panelMinWidth, align });

  const searchRef = useRef(null);
  const listRef = useRef(null);

  const safeOptions = useMemo(() => normaliseOptions(options), [options]);

  const selected = useMemo(() => {
    const match = safeOptions.find((option) => option.value === value);
    if (match) return match;
    // A value that is not one of the options (a manually typed state or a
    // country the bundle does not know) is still shown as its own label.
    const label = fallbackLabel(value);
    return label ? { value, label, custom: true } : null;
  }, [safeOptions, value]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return safeOptions;
    return safeOptions.filter((option) =>
      `${option.label} ${option.description || ""} ${option.keywords || ""}`
        .toLowerCase()
        .includes(term),
    );
  }, [safeOptions, query]);

  // A typed value that is not an existing option can be committed manually, so
  // the field always works even when live location data is unavailable.
  const displayed = useMemo(() => {
    const term = query.trim();
    if (!allowCustom || !term) return filtered;
    const exists = safeOptions.some(
      (option) => option.label.toLowerCase() === term.toLowerCase(),
    );
    if (exists) return filtered;
    return [...filtered, { value: term, label: term, custom: true }];
  }, [allowCustom, filtered, safeOptions, query]);

  useEffect(() => {
    if (!open) return undefined;
    setActive(0);
    setQuery("");
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const commit = (option) => {
    if (!option) return;
    onChange?.(option.value, option);
    closeDropdown({ restoreFocus: true });
  };

  const onTriggerKeyDown = (event) => {
    if (disabled) return;
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      openDropdown();
    }
  };

  const onPopupKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDropdown({ restoreFocus: true });
      return;
    }
    if (event.key === "Tab") {
      closeDropdown();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, displayed.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(Math.max(displayed.length - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      commit(displayed[active]);
    }
  };

  const listId = `${id || "select"}-listbox`;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={toggleDropdown}
        onKeyDown={onTriggerKeyDown}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-left text-sm text-ink outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand/60 disabled:cursor-not-allowed disabled:bg-mist disabled:text-faint ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected
            ? renderValue
              ? renderValue(selected)
              : (
                <>
                  {selected.flag ? <span aria-hidden="true">{selected.flag}</span> : null}
                  <span className="truncate">{selected.label}</span>
                  {selected.description ? (
                    <span className="text-faint">{selected.description}</span>
                  ) : null}
                </>
              )
            : <span className="truncate text-faint">{placeholder}</span>}
        </span>
        <ChevronDown aria-hidden="true" className={dropdownChevronState(open)} />
      </button>

      {mounted && position
        ? createPortal(
            <div
              ref={panelRef}
              style={{
                top: position.top,
                bottom: position.bottom,
                left: position.left,
                minWidth: position.minWidth,
                maxWidth: position.maxWidth,
              }}
              className={`${DROPDOWN_PANEL_BASE} ${dropdownPanelState(
                open ? "open" : "closed",
                Boolean(position.bottom),
              )} ${panelClassName}`}
            >
              <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                <Search aria-hidden="true" className="h-4 w-4 text-faint" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onPopupKeyDown}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  autoComplete="off"
                  className={DROPDOWN_SEARCH_CLASS}
                />
              </div>

              <ul
                ref={listRef}
                id={listId}
                role="listbox"
                aria-label={ariaLabel}
                aria-busy={loading}
                aria-activedescendant={
                  displayed[active] ? `${listId}-${active}` : undefined
                }
                className="max-h-64 overflow-y-auto p-1.5"
              >
                {loading ? (
                  <li className="px-3 py-2 text-sm text-faint">Loading…</li>
                ) : displayed.length === 0 ? (
                  <li className="px-3 py-2 text-sm text-faint">{emptyText}</li>
                ) : (
                  displayed.map((option, index) => {
                    const isSelected = option.value === value;
                    const isCustom = option.custom;
                    return (
                      <li
                        key={
                          isCustom
                            ? `custom-${option.value}`
                            : `${option.value}-${index}`
                        }
                        id={`${listId}-${index}`}
                        data-index={index}
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActive(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => commit(option)}
                        className={dropdownOptionClass(index === active)}
                      >
                        {isCustom ? (
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="truncate">
                              {customOptionLabel
                                ? customOptionLabel(option.value)
                                : `Use “${option.value}”`}
                            </span>
                          </span>
                        ) : renderOption ? (
                          renderOption(option, isSelected)
                        ) : (
                          <span className="flex min-w-0 items-center gap-2">
                            {option.flag ? (
                              <span aria-hidden="true">{option.flag}</span>
                            ) : null}
                            <span className="truncate">{option.label}</span>
                            {option.description ? (
                              <span className="text-faint">
                                {option.description}
                              </span>
                            ) : null}
                          </span>
                        )}
                        {isSelected ? (
                          <Check
                            aria-hidden="true"
                            className="h-4 w-4 text-brand-text"
                          />
                        ) : null}
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
