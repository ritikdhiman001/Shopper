import { useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import useDropdown from "../../hooks/useDropdown";
import {
  DROPDOWN_PANEL_BASE,
  dropdownPanelState,
} from "../../lib/dropdownStyles";

/**
 * An animated dropdown menu that is anchored to its trigger.
 *
 * The menu is rendered in a portal at the end of the document and positioned
 * against the trigger, so it is never cut off by a scrolling table or by a
 * card with `overflow-hidden` above it. The position is clamped to the
 * viewport, which keeps it on screen on a phone.
 *
 * The trigger is rendered by the caller so the menu can sit inside any
 * layout:
 *
 *   <Menu
 *     align="right"
 *     label="Account"
 *     trigger={({ open, toggle, triggerRef, triggerProps }) => (
 *       <button ref={triggerRef} {...triggerProps} onClick={toggle}>
 *         Account
 *       </button>
 *     )}
 *   >
 *     {(close) => <MenuItem onClick={close}>Profile</MenuItem>}
 *   </Menu>
 *
 * Keyboard: Enter, Space or ArrowDown open the menu and move the focus to
 * the first row; ArrowUp and ArrowDown walk the rows; Home and End jump to
 * the ends; Escape closes the menu and returns the focus to the trigger.
 */
export default function Menu({
  label = "Menu",
  align = "right",
  trigger,
  children,
  panelClassName = "",
  minPanelWidth = 184,
  maxWidth = 320,
}) {
  const {
    open,
    mounted,
    position,
    openDropdown,
    closeDropdown,
    containerRef,
    triggerRef,
    panelRef,
  } = useDropdown({ align, minPanelWidth });

  // The focus walks the rows that are marked as menu items. A row is marked by
  // the `data-menu-item` attribute, so any link or button in the menu can
  // take part.
  const moveFocus = useCallback((direction) => {
    const rows = Array.from(
      panelRef.current?.querySelectorAll("[data-menu-item]") || [],
    ).filter((row) => !row.hasAttribute("disabled"));
    if (!rows.length) return;
    const current = rows.indexOf(document.activeElement);
    const next =
      direction === "first"
        ? 0
        : direction === "last"
          ? rows.length - 1
          : (current + direction + rows.length) % rows.length;
    rows[next]?.focus();
  }, [panelRef]);

  // The focus moves into the menu once it is open, so a keyboard user lands
  // on the first row instead of being stranded on the trigger.
  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => moveFocus("first"));
    return () => cancelAnimationFrame(frame);
  }, [open, moveFocus]);

  const onTriggerKeyDown = (event) => {
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      openDropdown();
    }
  };

  const onPanelKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveFocus(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveFocus("first");
    } else if (event.key === "End") {
      event.preventDefault();
      moveFocus("last");
    }
  };

  const triggerProps = {
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": `${label.replace(/\s+/g, "-").toLowerCase()}-menu`,
    onKeyDown: onTriggerKeyDown,
  };

  return (
    <div ref={containerRef} className="relative">
      {trigger
        ? trigger({
            open,
            toggle: open ? closeDropdown : openDropdown,
            triggerRef,
            triggerProps,
          })
        : null}

      {mounted && position
        ? createPortal(
            <div
              ref={panelRef}
              id={triggerProps["aria-controls"]}
              role="menu"
              aria-label={label}
              onKeyDown={onPanelKeyDown}
              style={{
                top: position.top,
                bottom: position.bottom,
                left: position.left,
                minWidth: position.minWidth,
                maxWidth: Math.min(position.maxWidth, maxWidth),
              }}
              className={`${DROPDOWN_PANEL_BASE} ${dropdownPanelState(
                open ? "open" : "closed",
                Boolean(position.bottom),
              )} ${panelClassName}`}
            >
              {children ? children({ close: closeDropdown, open }) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
