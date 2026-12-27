/**
 * Presentation metadata for admin notifications.
 *
 * Kept free of React components so the linter's fast-refresh rule is happy and
 * the mapping can be unit tested.
 */

export const NOTIFICATION_TYPES = [
  "NEW_ORDER",
  "PAYMENT_FAILED",
  "NEW_REVIEW",
  "NEW_CUSTOMER",
];

export const NOTIFICATION_META = {
  NEW_ORDER: {
    label: "New order",
    accent: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
  },
  PAYMENT_FAILED: {
    label: "Payment failed",
    accent: "text-red-600 dark:text-red-400",
    bg: "bg-red-500/10",
  },
  NEW_REVIEW: {
    label: "New review",
    accent: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-500/10",
  },
  NEW_CUSTOMER: {
    label: "New customer",
    accent: "text-brand-text",
    bg: "bg-brand/10",
  },
};

export const NOTIFICATION_FALLBACK = {
  label: "Update",
  accent: "text-muted",
  bg: "bg-mist",
};

export const notificationMeta = (type) =>
  NOTIFICATION_META[type] || NOTIFICATION_FALLBACK;

/** Filters offered on the history page. */
export const NOTIFICATION_TYPE_FILTERS = [
  { value: "", label: "All activity" },
  { value: "NEW_ORDER", label: "New orders" },
  { value: "PAYMENT_FAILED", label: "Failed payments" },
  { value: "NEW_REVIEW", label: "Reviews" },
  { value: "NEW_CUSTOMER", label: "Customers" },
];

/**
 * Compact relative timestamp: "Just now", "12m ago", "3h ago", "2d ago", then a
 * short calendar date for anything older than a week.
 */
export const relativeTime = (value, now = Date.now()) => {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "";

  const diff = Math.max(0, now - time);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};
