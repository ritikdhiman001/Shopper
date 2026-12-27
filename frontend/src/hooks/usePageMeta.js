import { useEffect } from "react";

const BRAND = "Shopper";

/**
 * Keeps the document title and meta description in sync with the current
 * page for SEO and share previews. Admin pages can opt out of indexing.
 */
export function usePageMeta({ title, description, noindex = false }) {
  useEffect(() => {
    const previousTitle = document.title;
    if (title) {
      document.title = title.includes(BRAND) ? title : `${title} · ${BRAND}`;
    }

    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta?.getAttribute("content");
    if (description && meta) meta.setAttribute("content", description);

    const robots = document.querySelector('meta[name="robots"]');
    let createdRobots = false;
    if (noindex) {
      const tag = robots || document.createElement("meta");
      if (!robots) {
        tag.setAttribute("name", "robots");
        tag.setAttribute("content", "noindex, nofollow");
        document.head.appendChild(tag);
        createdRobots = true;
      } else {
        tag.setAttribute("content", "noindex, nofollow");
      }
    }

    return () => {
      document.title = previousTitle;
      if (description && meta) {
        meta.setAttribute(
          "content",
          previousDescription ||
            "Shopper — everyday essentials and trend-led fashion for men, women and kids.",
        );
      }
      if (noindex) {
        if (createdRobots) {
          document
            .querySelector('meta[name="robots"][content="noindex, nofollow"]')
            ?.remove();
        } else if (robots) {
          robots.removeAttribute("content");
        }
      }
    };
  }, [title, description, noindex]);
}
