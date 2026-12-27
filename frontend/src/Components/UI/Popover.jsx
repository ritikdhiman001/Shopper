import { useEffect, useRef, useState } from "react";

/**
 * A panel that floats over the page, anchored by the caller through its
 * placement classes.
 *
 * It is used where a menu has to sit in a fixed place rather than directly
 * under a trigger — the notification popover, for example, which is pinned to
 * the top of the screen on a phone.
 *
 * The panel stays mounted for a moment after it closes so the exit
 * transition can run, and it closes on an outside click or on Escape.
 */
export default function Popover({
  open,
  onClose,
  label,
  trigger,
  children,
  placement = "right",
  panelClassName = "",
  closeDelay = 200,
}) {
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef(null);
  const panelRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    if (open) {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      setMounted(true);
      return undefined;
    }
    if (!mounted) return undefined;
    timer.current = setTimeout(() => setMounted(false), closeDelay);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [open, mounted, closeDelay]);

  // An outside click closes the panel. The listener only runs while the
  // panel is on screen.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (containerRef.current?.contains(event.target)) return;
      if (panelRef.current?.contains(event.target)) return;
      onClose?.();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  // The panel slides out of the direction it came from: down when it hangs
  // from the top of the screen, up when it sits at the bottom.
  const state = open
    ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
    : `pointer-events-none scale-[0.98] opacity-0 ${
        placement === "bottom" ? "translate-y-2" : "-translate-y-2"
      }`;

  return (
    <div ref={containerRef} className="relative">
      {trigger ? trigger({ open }) : null}

      {mounted ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={label}
          className={`fixed z-[75] origin-top overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-2xl transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${state} ${panelClassName}`}
        >
          {children ? children({ close: onClose }) : null}
        </div>
      ) : null}
    </div>
  );
}
