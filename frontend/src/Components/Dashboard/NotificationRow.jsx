import { Link } from "react-router-dom";
import { Check, RotateCcw, Trash2 } from "lucide-react";
import NotificationIcon from "./NotificationIcon";
import { notificationMeta, relativeTime } from "../../lib/notifications";

/**
 * One notification. Clicking the body opens the related admin page (and marks
 * the notification read); the trailing controls toggle read state or delete.
 */
const NotificationRow = ({
  notification,
  onOpen,
  onToggleRead,
  onDelete,
  busy = false,
  compact = false,
}) => {
  const meta = notificationMeta(notification.type);
  const unread = !notification.isRead;

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p
          className={`truncate text-sm font-semibold transition-colors group-hover:text-brand-text ${
            unread ? "text-ink" : "text-muted"
          }`}
        >
          {notification.title}
        </p>
        {unread ? (
          <span
            className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-solid"
            aria-label="Unread"
          />
        ) : null}
      </div>
      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">
        {notification.message}
      </p>
      <div className="mt-1.5 flex items-center gap-2">
        <span className={`text-[11px] font-semibold ${meta.accent}`}>
          {meta.label}
        </span>
        <span className="text-faint" aria-hidden="true">
          ·
        </span>
        <span className="text-[11px] text-faint">
          {relativeTime(notification.createdAt)}
        </span>
      </div>
    </>
  );

  return (
    <div
      className={`flex gap-3 ${compact ? "px-4 py-3" : "px-4 py-4 sm:px-5"} ${
        unread ? "bg-brand/[0.04]" : ""
      } transition-colors hover:bg-mist/60`}
    >
      <NotificationIcon type={notification.type} />

      <div className="min-w-0 flex-1">
        {notification.link ? (
          <Link
            to={notification.link}
            onClick={() => onOpen?.(notification)}
            className="group block focus-visible:outline-none"
          >
            {body}
          </Link>
        ) : (
          <div>{body}</div>
        )}
      </div>

      <div className="flex shrink-0 items-start gap-0.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => onToggleRead?.(notification)}
          aria-label={unread ? "Mark as read" : "Mark as unread"}
          title={unread ? "Mark as read" : "Mark as unread"}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-40"
        >
          {unread ? <Check size={15} /> : <RotateCcw size={15} />}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onDelete?.(notification)}
          aria-label="Delete notification"
          title="Delete"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/10 hover:text-red-600 disabled:opacity-40"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
};

export default NotificationRow;
