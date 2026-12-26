import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import useDropdown from "../../hooks/useDropdown";
import {
  DROPDOWN_PANEL_BASE,
  dropdownChevronState,
  dropdownOptionClass,
  dropdownPanelState,
} from "../../lib/dropdownStyles";
import { normaliseOptions } from "../../lib/options";

/**
 * The plain dropdown used everywhere a short list of options is picked.
 *
 * It replaces the native `<select>` so that every menu in the shop opens,
 * highlights and closes the same way: a short fade and a small rise, a soft
 * hover on the options and a check mark on the current one.
 *
 * Keyboard: Enter/Space/ArrowDown open the menu, ArrowUp/ArrowDown move,
 * Home/End jump, Enter selects, Escape closes and returns the focus to the
 * trigger, Tab closes it.
 *
 * ARIA: the trigger is a `combobox` with `aria-expanded`/`aria-controls`; the
 * panel is a `listbox` of `option`s with `aria-selected` and
 * `aria-activedescendant`.
 */
export default function Select({
  id,
  name,
  options = [],
  value,
  onChange,
  ariaLabel = "Select an option",
  placeholder = "Select",
  disabled = false,
  className = "",
  buttonClassName = "",
  panelClassName = "",
  panelMinWidth = 0,
  renderValue,
  renderOption,
  align = "left",
  height = "h-11",
}) {
  const safeOptions = useMemo(() => normaliseOptions(options), [options]);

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

  const [active, setActive] = useState(0);
  const listRef = useRef(null);

  const selectedIndex = safeOptions.findIndex(
    (option) => option.value === value,
  );
  const selected = selectedIndex === -1 ? null : safeOptions[selectedIndex];

  useEffect(() => {
    if (!open) return;
    setActive(selectedIndex === -1 ? 0 : selectedIndex);
  }, [open, selectedIndex]);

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
    // While the menu is open the trigger hands the key over to the panel
    // handler below, which navigates the options.
    if (open) return;
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      openDropdown();
    }
  };

  const onPanelKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, safeOptions.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(Math.max(safeOptions.length - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      commit(safeOptions[active]);
    } else if (event.key === "Tab") {
      closeDropdown();
    }
  };

  const listId = `${id || name || "select"}-listbox`;

  // A native `<select>` keeps a hidden input in the DOM so a form can still
  // read the value. The same is done here.
  const hiddenValue =
    selected?.value ?? (value === undefined || value === null ? "" : String(value));

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {name ? (
        <input type="hidden" name={name} value={hiddenValue} readOnly />
      ) : null}

      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={
          open && safeOptions[active] ? `${listId}-${active}` : undefined
        }
        disabled={disabled}
        onClick={toggleDropdown}
        onKeyDown={open ? onPanelKeyDown : onTriggerKeyDown}
        className={`flex ${height} w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-left text-sm text-ink outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand/60 disabled:cursor-not-allowed disabled:bg-mist disabled:text-faint ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected
            ? renderValue
              ? renderValue(selected)
              : <span className="truncate">{selected.label}</span>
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
              <ul
                ref={listRef}
                id={listId}
                role="listbox"
                aria-label={ariaLabel}
                className="max-h-64 overflow-y-auto p-1.5"
              >
                {safeOptions.length === 0 ? (
                  <li className="px-3 py-2 text-sm text-faint">No options</li>
                ) : (
                  safeOptions.map((option, index) => {
                    const isSelected = option.value === value;
                    return (
                      <li
                        key={`${option.value}-${index}`}
                        id={`${listId}-${index}`}
                        data-index={index}
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActive(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => commit(option)}
                        className={dropdownOptionClass(index === active)}
                      >
                        {renderOption ? (
                          renderOption(option, isSelected)
                        ) : (
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="truncate">{option.label}</span>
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
