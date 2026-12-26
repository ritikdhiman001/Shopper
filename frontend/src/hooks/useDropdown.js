import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The shared open/close behaviour for every dropdown in the shop.
 *
 * A dropdown has two pieces of state:
 *
 *   - `open` is the real state. It drives `aria-expanded` and the panel's
 *     visibility, and it flips immediately so the panel can animate out.
 *   - `mounted` says whether the panel is in the DOM at all. The panel stays
 *     mounted for a moment after it closes, which is what lets the exit
 *     transition run instead of the panel vanishing.
 *
 * The hook also owns the parts every dropdown needs: closing on an outside
 * click, closing on Escape, and returning focus to the trigger.
 *
 * The panel is rendered in a portal at the end of the document and positioned
 * against the trigger, so a dropdown inside a scrolling table or a card with
 * `overflow-hidden` is not cut off by its ancestors.
 */
export default function useDropdown({
  closeDelay = 200,
  gap = 8,
  minPanelWidth = 0,
  align = "left",
} = {}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState(null);

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const closeTimer = useRef(null);

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  /**
   * Places the panel under the trigger, or above it when there is not enough
   * room below. The panel never runs off the side of the screen.
   */
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 12;

    const maxWidth = Math.min(360, viewportWidth - margin * 2);
    const minWidth = Math.min(Math.max(rect.width, minPanelWidth), maxWidth);
    const panelHeight = panelRef.current?.offsetHeight || 0;

    const spaceBelow = viewportHeight - rect.bottom;
    const flip = panelHeight > spaceBelow && rect.top > spaceBelow;

    // The panel is as wide as its content, so the width is only known once it
    // has been rendered. Until then the trigger width is the best estimate.
    const panelWidth = panelRef.current?.offsetWidth || minWidth;

    // The panel lines up with the edge of the trigger it is meant to sit
    // under, and is nudged back on screen if it would run off the side.
    const preferredLeft =
      align === "right" ? rect.right - panelWidth : rect.left;

    const left = Math.min(
      Math.max(preferredLeft, margin),
      Math.max(margin, viewportWidth - margin - panelWidth),
    );

    setPosition((previous) => {
      const next = {
        top: flip ? undefined : rect.bottom + gap,
        bottom: flip ? viewportHeight - rect.top + gap : undefined,
        left,
        minWidth,
        maxWidth,
      };
      if (
        previous &&
        previous.top === next.top &&
        previous.bottom === next.bottom &&
        previous.left === next.left &&
        previous.minWidth === next.minWidth &&
        previous.maxWidth === next.maxWidth
      ) {
        return previous;
      }
      return next;
    });
  }, [align, gap, minPanelWidth]);

  const openDropdown = useCallback(() => {
    clearCloseTimer();
    // The panel is placed before it is mounted, so it appears in its closed
    // state first and can animate open.
    updatePosition();
    setMounted(true);
    // The panel needs to be in the DOM in its closed state for one frame,
    // otherwise the browser has nothing to transition from.
    requestAnimationFrame(() => setOpen(true));
  }, [updatePosition]);

  const closeDropdown = useCallback(
    ({ restoreFocus = false } = {}) => {
      clearCloseTimer();
      setOpen(false);
      closeTimer.current = setTimeout(() => setMounted(false), closeDelay);
      if (restoreFocus) triggerRef.current?.focus();
    },
    [closeDelay],
  );

  const toggleDropdown = useCallback(() => {
    if (open) closeDropdown();
    else openDropdown();
  }, [open, closeDropdown, openDropdown]);

  // An outside click closes the dropdown. The listener is only attached while
  // the panel is on screen. The panel lives in a portal, so it is checked
  // separately from the trigger.
  useEffect(() => {
    if (!mounted) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      if (containerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closeDropdown();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [mounted, closeDropdown]);

  // Escape closes the dropdown and puts the focus back on the trigger.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeDropdown({ restoreFocus: true });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, closeDropdown]);

  // The panel follows the trigger while it is open, so scrolling or resizing
  // the window never leaves it hanging in the wrong place. The position is
  // measured again whenever it changes, because the height of the panel —
  // which decides whether the menu opens upwards — is only known once the
  // panel itself has been rendered.
  useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, position, updatePosition]);

  useEffect(() => clearCloseTimer, []);

  return {
    open,
    mounted,
    position,
    openDropdown,
    closeDropdown,
    toggleDropdown,
    containerRef,
    triggerRef,
    panelRef,
    updatePosition,
  };
}
