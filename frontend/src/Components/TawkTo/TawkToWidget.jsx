import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SCRIPT_ID = "tawk-to-widget-script";
const STYLE_ID = "tawk-to-widget-style";
const SCRIPT_SRC =
  "https://embed.tawk.to/6b2fc72652278943fb19e3a7/1kapa3rr2";

const ADMIN_PATH = /^\/admin(login)?(\/|$)/;

const isAdminPath = (pathname) => ADMIN_PATH.test(pathname || "");

const getState = () => {
  if (typeof window === "undefined") return null;
  if (!window.__shopperTawk) {
    window.__shopperTawk = { status: "idle", hidden: false };
  }
  return window.__shopperTawk;
};

/**
 * tawk.to renders its launcher in a fixed iframe pinned to the bottom-right
 * corner, which would sit on top of the mobile bottom nav and the compare
 * tray. `customStyle` only accepts offsets on load, so a small stylesheet
 * keeps the launcher clear of both on small screens.
 */
const ensureOffsetStyle = () => {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @media (max-width: 767px) {
      #tawk-bubble-container,
      .tawk-min-container {
        bottom: calc(8.75rem + env(safe-area-inset-bottom)) !important;
      }
    }
  `;
  document.head.appendChild(style);
};

const applyVisibility = (hidden) => {
  const state = getState();
  if (!state) return;
  state.hidden = hidden;
  const api = window.Tawk_API;
  if (!api) return;
  try {
    if (hidden) {
      api.hideWidget?.();
    } else {
      api.showWidget?.();
    }
  } catch {
    // The provider's globals may not be ready yet; `onLoad` re-applies this.
  }
};

const loadScript = () => {
  const state = getState();
  if (
    !state ||
    state.status === "loading" ||
    state.status === "loaded" ||
    state.status === "error"
  ) {
    return;
  }
  if (
    document.getElementById(SCRIPT_ID) ||
    typeof window.Tawk_API?.hideWidget === "function"
  ) {
    state.status = "loaded";
    return;
  }

  state.status = "loading";

  const api = (window.Tawk_API = window.Tawk_API || {});
  api.customStyle = {
    zIndex: 60,
    visibility: {
      desktop: { position: "br", xOffset: 24, yOffset: 20 },
      mobile: { position: "br", xOffset: 16, yOffset: 148 },
    },
  };

  if (typeof api.onLoad !== "function") {
    api.onLoad = () => {
      state.status = "loaded";
      applyVisibility(state.hidden);
    };
  }

  ensureOffsetStyle();

  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.src = SCRIPT_SRC;
  script.async = true;
  script.defer = true;
  script.charset = "UTF-8";
  script.onerror = () => {
    state.status = "error";
    script.remove();
    console.warn("[tawk.to] chat widget failed to load");
  };
  document.head.appendChild(script);
};

const TawkToWidget = () => {
  const { pathname } = useLocation();
  const hidden = isAdminPath(pathname);

  useEffect(() => {
    const state = getState();
    if (!state) return;

    if (hidden) {
      applyVisibility(true);
      return;
    }

    // Defer loading until the first storefront page so admin-only visitors
    // never download the chat bundle.
    loadScript();
    applyVisibility(false);
  }, [hidden]);

  return null;
};

export default TawkToWidget;
