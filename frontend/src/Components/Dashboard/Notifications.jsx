import { useEffect, useState } from "react";
import { Bell, CheckCheck, LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  clearNotifications,
  deleteNotification,
  getNotifications,
  handleAdminAuthFailure,
  markAllNotificationsRead,
  updateNotification,
} from "../../lib/api";
import {
  NOTIFICATION_TYPE_FILTERS,
} from "../../lib/notifications";
import { emitNotificationsChanged } from "../../hooks/useNotificationCount";
import { usePageMeta } from "../../hooks/usePageMeta";
import NotificationRow from "./NotificationRow";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "read", label: "Read" },
];

const LIMIT = 20;

const Notifications = () => {
  usePageMeta({ title: "Admin notifications", noindex: true });

  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");
    getNotifications({ status, type, page, limit: LIMIT })
      .then((res) => {
        if (!active) return;
        setData(Array.isArray(res?.data) ? res.data : []);
        setPagination(res?.pagination ?? null);
        setUnreadCount(Number(res?.unreadCount) || 0);
      })
      .catch((err) => {
        if (!active) return;
        if (handleAdminAuthFailure(err)) return;
        setError(err.message || "Failed to load notifications");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, type, page, refreshKey]);

  const refresh = () => {
    emitNotificationsChanged();
    setRefreshKey((value) => value + 1);
  };

  const changeStatus = (next) => {
    setStatus(next);
    setPage(1);
  };

  const changeType = (next) => {
    setType(next);
    setPage(1);
  };

  const toggleRead = async (notification) => {
    setBusyId(notification.id);
    try {
      await updateNotification(notification.id, !notification.isRead);
      setData((prev) =>
        prev.map((row) =>
          row.id === notification.id ? { ...row, isRead: !row.isRead } : row,
        ),
      );
      refresh();
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not update the notification");
    } finally {
      setBusyId("");
    }
  };

  const remove = async (notification) => {
    setBusyId(notification.id);
    try {
      await deleteNotification(notification.id);
      setData((prev) => prev.filter((row) => row.id !== notification.id));
      toast.success("Notification deleted");
      refresh();
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not delete the notification");
    } finally {
      setBusyId("");
    }
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setData((prev) => prev.map((row) => ({ ...row, isRead: true })));
      toast.success("All notifications marked read");
      refresh();
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not update notifications");
    } finally {
      setMarkingAll(false);
    }
  };

  const clearRead = async () => {
    if (!window.confirm("Delete all read notifications?")) return;
    setClearing(true);
    try {
      const res = await clearNotifications("read");
      const deleted = res?.data?.deleted ?? 0;
      toast.success(
        deleted ? `${deleted} notification${deleted === 1 ? "" : "s"} cleared` : "Nothing to clear",
      );
      refresh();
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not clear notifications");
    } finally {
      setClearing(false);
    }
  };

  const total = pagination?.total ?? data.length;
  const totalPages = Math.max(
    1,
    Math.ceil((pagination?.total || data.length) / LIMIT),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Activity
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-muted">
            Orders, payments, reviews and new customers in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink">
            <Bell size={17} className="text-muted" />
            {unreadCount} unread
          </div>
          <button
            type="button"
            onClick={markAll}
            disabled={markingAll || unreadCount === 0}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-on-ink transition-colors hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCheck size={16} /> Mark all read
          </button>
          <button
            type="button"
            onClick={clearRead}
            disabled={clearing}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-muted transition-colors hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={15} /> Clear read
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter by read state"
        >
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => changeStatus(filter.value)}
              aria-pressed={status === filter.value}
              className={`h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
                status === filter.value
                  ? "bg-ink text-on-ink"
                  : "border border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm text-muted">
          <span className="hidden sm:inline">Type</span>
          <select
            value={type}
            onChange={(event) => changeType(event.target.value)}
            aria-label="Filter by notification type"
            className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          >
            {NOTIFICATION_TYPE_FILTERS.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
        {isLoading ? (
          <div className="grid place-items-center py-24">
            <LoaderCircle className="h-9 w-9 animate-spin text-muted" />
            <span className="sr-only">Loading notifications</span>
          </div>
        ) : error ? (
          <div className="px-6 py-20 text-center">
            <p className="font-semibold text-red-600">{error}</p>
            <button
              type="button"
              onClick={refresh}
              className="mt-3 text-sm font-semibold text-brand-text hover:underline"
            >
              Try again
            </button>
          </div>
        ) : data.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-20 text-center">
            <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-mist text-muted">
              <Bell className="h-7 w-7" />
            </div>
            <p className="font-display font-semibold text-ink">
              No notifications found
            </p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              {status === "all" && !type
                ? "New orders, reviews and signups will appear here as they happen."
                : "Nothing matches this filter yet — try widening it."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {data.map((notification) => (
              <li key={notification.id}>
                <NotificationRow
                  notification={notification}
                  busy={busyId === notification.id}
                  onOpen={(row) => {
                    if (!row.isRead) {
                      updateNotification(row.id, true)
                        .then(() => {
                          setData((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? { ...item, isRead: true }
                                : item,
                            ),
                          );
                          emitNotificationsChanged();
                        })
                        .catch(() => {});
                    }
                  }}
                  onToggleRead={toggleRead}
                  onDelete={remove}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {pagination && total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Page {pagination.page} of {totalPages} · {total} total
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="h-9 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!pagination.hasMore || isLoading}
              onClick={() => setPage((value) => value + 1)}
              className="h-9 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default Notifications;
