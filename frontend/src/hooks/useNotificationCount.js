import { useCallback, useEffect, useRef, useState } from "react";
import { getUnreadNotificationCount } from "../lib/api";

/** Fired by any notification mutation so every watcher refreshes its badge. */
export const NOTIFICATIONS_CHANGED = "admin-notifications-change";

export const emitNotificationsChanged = () => {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
};

/**
 * Polls the unread notification count.
 *
 * Polling (rather than a persistent connection) keeps the admin working on
 * serverless hosts where long-lived streams are not reliable, and still feels
 * live: it refreshes every 30s, when the tab regains focus, and immediately
 * after any local mutation. Hidden tabs are skipped so a background tab does
 * not spend requests.
 */
export function useNotificationCount({ enabled = true, intervalMs = 30000 } = {}) {
  const [count, setCount] = useState(0);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const res = await getUnreadNotificationCount();
      if (!alive.current) return;
      setCount(Number(res?.data?.count) || 0);
    } catch {
      // A background badge poll must never clear the session or redirect. If
      // the admin's token really is invalid, the page's own data fetch will
      // handle it; here we simply keep the last known count.
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    refresh();

    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = setInterval(tick, intervalMs);
    const onVisible = () => tick();

    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [enabled, intervalMs, refresh]);

  return { count, refresh };
}
