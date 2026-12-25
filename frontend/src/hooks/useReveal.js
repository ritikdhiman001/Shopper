import { useCallback, useEffect, useRef } from "react";

/**
 * Attaches an IntersectionObserver to the returned ref and toggles
 * `.is-visible` so the `.reveal` class animates the element in.
 * Uses a callback ref so it also works when the node mounts later.
 */
export function useReveal(options = {}) {
  const { threshold = 0.12, rootMargin = "0px 0px -40px 0px" } = options;
  const observerRef = useRef(null);
  const nodeRef = useRef(null);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return;

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      node.classList.add("is-visible");
      return;
    }

    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observerRef.current.unobserve(entry.target);
          }
        });
      },
      { threshold, rootMargin },
    );

    observerRef.current.observe(node);
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, [threshold, rootMargin]);

  const ref = useCallback(
    (node) => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
      nodeRef.current = node;
      if (!node) return;

      if (
        typeof IntersectionObserver === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        node.classList.add("is-visible");
        return;
      }

      observerRef.current = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observerRef.current?.unobserve(entry.target);
            }
          });
        },
        { threshold, rootMargin },
      );
      observerRef.current.observe(node);
    },
    [threshold, rootMargin],
  );

  return ref;
}
