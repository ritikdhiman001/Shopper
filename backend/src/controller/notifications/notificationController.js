import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { NOTIFICATION_TYPES } from "../../lib/notifications.js";

const STATUS_FILTERS = ["all", "unread", "read"];
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const positiveInt = (value, fallback) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
};

/**
 * Validates and normalises the history query string.
 *
 * @returns {{ error: string } | { status: string, type: string|null, page: number, limit: number }}
 */
export const parseNotificationQuery = (query = {}) => {
  const status = String(query.status ?? "all").toLowerCase() || "all";
  if (!STATUS_FILTERS.includes(status)) {
    return { error: "Status must be all, unread or read" };
  }

  let type = null;
  if (query.type && String(query.type).toLowerCase() !== "all") {
    type = String(query.type).toUpperCase();
    if (!NOTIFICATION_TYPES.includes(type)) {
      return { error: "Unknown notification type" };
    }
  }

  return {
    status,
    type,
    page: positiveInt(query.page, 1),
    limit: Math.min(positiveInt(query.limit, DEFAULT_LIMIT), MAX_LIMIT),
  };
};

const isReadFilter = (status) => {
  if (status === "unread") return { isRead: false };
  if (status === "read") return { isRead: true };
  return {};
};

/** Admin: paginated, filterable notification history plus the unread badge. */
export const listNotifications = async (req, res) => {
  try {
    const parsed = parseNotificationQuery(req.query);
    if (parsed.error) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    const { status, type, page, limit } = parsed;
    const where = {
      ...isReadFilter(status),
      ...(type ? { type } : {}),
    };

    const [rows, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { isRead: false } }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.status(200).json({
      success: true,
      data: rows,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    return sendServerError(res, error, "Could not load notifications");
  }
};

/** Admin: just the unread badge count — cheap enough to poll. */
export const unreadNotificationCount = async (req, res) => {
  try {
    const count = await prisma.notification.count({ where: { isRead: false } });
    return res.status(200).json({ success: true, data: { count } });
  } catch (error) {
    return sendServerError(res, error, "Could not load notifications");
  }
};

/** Admin: mark a single notification read or unread. */
export const updateNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const { isRead } = req.body;

    if (typeof isRead !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isRead must be true or false",
      });
    }

    const notification = await prisma.notification.update({
      where: { id },
      data: { isRead },
    });

    return res.status(200).json({
      success: true,
      message: isRead ? "Notification marked read" : "Notification marked unread",
      data: notification,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res
        .status(404)
        .json({ success: false, message: "Notification not found" });
    }
    return sendServerError(res, error, "Could not update the notification");
  }
};

/** Admin: mark every unread notification as read. */
export const markAllNotificationsRead = async (req, res) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });

    return res.status(200).json({
      success: true,
      message: "All notifications marked read",
      data: { updated: result.count },
    });
  } catch (error) {
    return sendServerError(res, error, "Could not update notifications");
  }
};

/** Admin: delete one notification. */
export const deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.notification.delete({ where: { id } });
    return res.status(200).json({ success: true, message: "Notification deleted" });
  } catch (error) {
    if (error.code === "P2025") {
      return res
        .status(404)
        .json({ success: false, message: "Notification not found" });
    }
    return sendServerError(res, error, "Could not delete the notification");
  }
};

/**
 * Admin: clear notifications.
 *
 * Deletes read notifications by default; `?scope=all` clears the whole inbox.
 * Unread notifications are preserved by default so a clear action can never
 * silently hide work that still needs attention.
 */
export const clearNotifications = async (req, res) => {
  try {
    const scope = String(req.query.scope ?? "read").toLowerCase();
    if (scope !== "read" && scope !== "all") {
      return res
        .status(400)
        .json({ success: false, message: "Scope must be read or all" });
    }

    const result = await prisma.notification.deleteMany({
      where: scope === "all" ? {} : { isRead: true },
    });

    return res.status(200).json({
      success: true,
      message: "Notifications cleared",
      data: { deleted: result.count },
    });
  } catch (error) {
    return sendServerError(res, error, "Could not clear notifications");
  }
};
