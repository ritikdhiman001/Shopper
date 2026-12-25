import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import {
  deleteNotification,
  getNotifications,
  handleAdminAuthFailure,
  markAllNotificationsRead,
  updateNotification,
} from "../../lib/api";
import { emitNotificationsChanged } from "../../hooks/useNotificationCount";
import NotificationRow from "./NotificationRow";

const RECENT_LIMIT = 6;

/**
 * Sidebar bell with an unread badge and a quick notification popover.
 *
 * The unread count comes from the parent (polled once in AdminSidebar) so
 * mounting the sidebar in both its mobile and desktop layouts does not double
 * the polling. The list itself is fetched only when the popover opens.
 */
const NotificationBell = ({ count = 0, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const panelRef = useRef(null);
  const location = useLocation();

  // Close when navigating (the related page takes over).
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    document.addEventListener("mousedown", (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    });
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const load = async () => {
    setIsLoading(true);
    setError("");
    try {
      const res = await getNotifications({ status: "all", limit: RECENT_LIMIT });
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      setError(err.message || "Could not load notifications");
    } finally {
      setIsLoading(false);
    }
  };

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) load();
  };

  const changed = () => {
    emitNotificationsChanged();
    onChanged?.();
  };

  const refreshList = () => load();

  const toggleRead = async (notification) => {
    setBusyId(notification.id);
    try {
      await updateNotification(notification.id, !notification.isRead);
      setItems((prev) =>
        prev.map((row) =>
          row.id === notification.id ? { ...row, isRead: !row.isRead } : row,
        ),
      );
      changed();
    } catch (err) {
      if (!handleAdminAuthFailure(err)) setError(err.message || "Update failed");
    } finally {
      setBusyId("");
    }
  };

  const remove = async (notification) => {
    setBusyId(notification.id);
    try {
      await deleteNotification(notification.id);
      setItems((prev) => prev.filter((row) => row.id !== notification.id));
      changed();
    } catch (err) {
      if (!handleAdminAuthFailure(err)) setError(err.message || "Delete failed");
    } finally {
      setBusyId("");
    }
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((row) => ({ ...row, isRead: true })));
      changed();
    } catch (err) {
      if (!handleAdminAuthFailure(err)) setError(err.message || "Update failed");
    } finally {
      setMarkingAll(false);
    }
  };

  const openNotification = async (notification) => {
    setOpen(false);
    if (!notification.isRead) {
      try {
        await updateNotification(notification.id, true);
        changed();
      } catch {
        /* navigation should not be blocked by a read receipt */
      }
    }
  };

  const badge = count > 99 ? "99+" : count;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={
          count ? `Notifications, ${count} unread` : "Notifications"
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-mist"
      >
        <Bell size={17} />
        {count > 0 ? (
          <span className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-brand-solid px-1 text-[10px] font-bold leading-[18px] text-white">
            {badge}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-3 top-16 z-[75] overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-2xl animate-pop sm:inset-x-auto sm:right-6 sm:top-20 sm:w-[380px]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-ink">
                Notifications
              </h2>
              {count > 0 ? (
                <span className="rounded-full bg-brand-solid px-2 py-0.5 text-[10px] font-bold text-white">
                  {badge} new
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={markAll}
              disabled={markingAll || count === 0}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-text transition-opacity hover:underline disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {isLoading ? (
              <div className="grid place-items-center py-14">
                <LoaderCircle className="h-7 w-7 animate-spin text-muted" />
                <span className="sr-only">Loading notifications</span>
              </div>
            ) : error ? (
              <div className="px-4 py-10 text-center">
                <p className="text-sm font-semibold text-red-600">{error}</p>
                <button
                  type="button"
                  onClick={refreshList}
                  className="mt-2 text-xs font-semibold text-brand-text hover:underline"
                >
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-mist text-muted">
                  <Bell size={20} />
                </div>
                <p className="text-sm font-semibold text-ink">All caught up</p>
                <p className="mt-1 text-xs text-muted">
                  New orders, reviews and signups will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line/70">
                {items.map((notification) => (
                  <li key={notification.id}>
                    <NotificationRow
                      notification={notification}
                      compact
                      busy={busyId === notification.id}
                      onOpen={openNotification}
                      onToggleRead={toggleRead}
                      onDelete={remove}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-line px-4 py-2.5">
            <Link
              to="/admin/notifications"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-mist"
            >
              View all notifications
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default NotificationBell;
