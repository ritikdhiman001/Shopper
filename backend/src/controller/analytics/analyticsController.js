import { Prisma } from "../../../generated/prisma/index.js";
import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";

/**
 * Sales analytics.
 *
 * Every figure returned here is aggregated from the `Payment` table — the
 * authoritative record of what was charged. No value is invented, estimated or
 * cached: abandoned Razorpay attempts (CREATED) and failed payments (FAILED)
 * are excluded, while cash-on-delivery orders (PENDING) count because the order
 * has been placed.
 */

export const ANALYTICS_INTERVALS = ["day", "week", "month", "year"];
export const COMPLETED_STATUSES = ["PAID", "PENDING"];

const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 366 * 5;
const MAX_STRING = 120;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parses a date input into a UTC midnight Date, or null when invalid. */
export const parseDateOnly = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const text = String(value).slice(0, MAX_STRING);
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
    ),
  );
};

const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);

/**
 * Validates the analytics query. Returns `{ value }` or `{ error }`.
 *
 * The range is capped so an admin cannot ask the database to aggregate a
 * decade of rows in one request. `to` is inclusive (a whole day), and is
 * converted to an exclusive upper bound internally.
 */
export const parseAnalyticsParams = (query = {}) => {
  const interval = query.interval ? String(query.interval).toLowerCase() : "day";
  if (!ANALYTICS_INTERVALS.includes(interval)) {
    return {
      error: `Interval must be one of ${ANALYTICS_INTERVALS.join(", ")}`,
    };
  }

  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  let toDate = parseDateOnly(query.to);
  let fromDate = parseDateOnly(query.from);

  if (query.from && !fromDate) return { error: "From date is invalid" };
  if (query.to && !toDate) return { error: "To date is invalid" };

  if (!toDate) toDate = today;
  if (!fromDate) fromDate = addDays(toDate, -(DEFAULT_RANGE_DAYS - 1));

  if (fromDate > toDate) {
    return { error: "From date cannot be after the to date" };
  }

  const spanDays = Math.round((toDate - fromDate) / DAY_MS) + 1;
  if (spanDays > MAX_RANGE_DAYS) {
    return { error: "Date range cannot exceed five years" };
  }

  // Exclusive upper bound: midnight after the chosen `to` day.
  const to = addDays(toDate, 1);
  const from = fromDate;
  // Previous period has the same length and ends where the current one starts.
  const duration = to - from;
  const previousFrom = new Date(from.getTime() - duration);
  const previousTo = from;

  return {
    value: {
      interval,
      from,
      to,
      fromDate,
      toDate,
      previousFrom,
      previousTo,
    },
  };
};

/** The first bucket start for a date, aligned to the chosen interval. */
export const bucketStart = (date, interval) => {
  const d = new Date(date.getTime());
  if (interval === "day") {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  if (interval === "week") {
    // ISO weeks start on Monday.
    const day = d.getUTCDay();
    const diff = (day + 6) % 7;
    return addDays(
      new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())),
      -diff,
    );
  }
  if (interval === "month") {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  }
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
};

const nextBucket = (date, interval) => {
  if (interval === "day") return addDays(date, 1);
  if (interval === "week") return addDays(date, 7);
  if (interval === "month") {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
  }
  return new Date(Date.UTC(date.getUTCFullYear() + 1, 0, 1));
};

/**
 * Builds the complete, gap-free bucket list for a range. Charts must show a
 * point for every day/week/month even when nothing sold, otherwise the line
 * would imply activity where there was none.
 */
export const buildBuckets = (fromExclusive, toExclusive, interval) => {
  const buckets = [];
  if (!ANALYTICS_INTERVALS.includes(interval)) return buckets;
  const end = new Date(toExclusive.getTime() - 1);
  let cursor = bucketStart(fromExclusive, interval);
  let guard = 0;
  while (cursor <= end && guard < 5000) {
    buckets.push(cursor);
    cursor = nextBucket(cursor, interval);
    guard += 1;
  }
  return buckets;
};

/** Percentage change from previous to current. null means "no baseline". */
export const pctChange = (current, previous) => {
  const c = Number(current) || 0;
  const p = Number(previous) || 0;
  if (p === 0) return c === 0 ? 0 : null;
  return Math.round(((c - p) / p) * 1000) / 10;
};

const isoDay = (date) => new Date(date).toISOString().slice(0, 10);

const completedFilter = (from, to) =>
  Prisma.sql`p.status IN (${Prisma.join(COMPLETED_STATUSES)})
    AND p."createdAt" >= ${from}
    AND p."createdAt" < ${to}`;

/** Safe JSON-array explosion, even for a legacy row with a null payload. */
const itemsFrom = (from, to) => Prisma.sql`
  FROM "Payment" p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.items::jsonb) = 'array'
      THEN p.items::jsonb ELSE '[]'::jsonb END
  ) AS item
  LEFT JOIN "Clothes" c ON c.id::text = item->>'id'
  WHERE ${completedFilter(from, to)}
`;

const seriesQuery = async ({ interval, from, to }) => {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      date_trunc(${interval}, p."createdAt") AS bucket,
      COALESCE(SUM(p.amount), 0)::float AS revenue,
      COUNT(*)::int AS orders
    FROM "Payment" p
    WHERE ${completedFilter(from, to)}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const byBucket = new Map(
    rows.map((row) => [new Date(row.bucket).getTime(), row]),
  );

  return buildBuckets(from, to, interval).map((bucket) => {
    const match = byBucket.get(bucket.getTime());
    return {
      bucket: isoDay(bucket),
      revenue: Math.round(Number(match?.revenue) || 0),
      orders: Number(match?.orders) || 0,
    };
  });
};

const summaryQuery = async (from, to) => {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      COALESCE(SUM(p.amount), 0)::float AS revenue,
      COUNT(*)::int AS orders,
      COALESCE(SUM(p.subtotal), 0)::float AS subtotal,
      COALESCE(SUM(p.discount), 0)::float AS discount,
      COALESCE(SUM(p.shipping), 0)::float AS shipping,
      COALESCE(AVG(p.amount), 0)::float AS aov
    FROM "Payment" p
    WHERE ${completedFilter(from, to)}
  `);

  const row = rows?.[0] || {};
  return {
    revenue: Math.round(Number(row.revenue) || 0),
    orders: Number(row.orders) || 0,
    subtotal: Math.round(Number(row.subtotal) || 0),
    discount: Math.round(Number(row.discount) || 0),
    shipping: Math.round(Number(row.shipping) || 0),
    aov: Math.round(Number(row.aov) || 0),
  };
};

const topProductsQuery = async (from, to) => {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      item->>'id' AS id,
      COALESCE(MAX(c.name), MAX(item->>'name'), 'Unknown product') AS name,
      COALESCE(MAX(c.category::text), 'UNKNOWN') AS category,
      COALESCE(SUM(COALESCE((item->>'qty')::int, 0)), 0)::int AS units,
      COALESCE(SUM(COALESCE((item->>'lineTotal')::numeric, 0)), 0)::float AS revenue
    ${itemsFrom(from, to)}
    GROUP BY item->>'id'
    ORDER BY revenue DESC, units DESC
    LIMIT 8
  `);

  return rows.map((row) => ({
    id: row.id || null,
    name: row.name || "Unknown product",
    category: row.category || "UNKNOWN",
    units: Number(row.units) || 0,
    revenue: Math.round(Number(row.revenue) || 0),
  }));
};

const categoriesQuery = async (from, to) => {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      COALESCE(MAX(c.category::text), 'UNKNOWN') AS category,
      COALESCE(SUM(COALESCE((item->>'qty')::int, 0)), 0)::int AS units,
      COALESCE(SUM(COALESCE((item->>'lineTotal')::numeric, 0)), 0)::float AS revenue
    ${itemsFrom(from, to)}
    GROUP BY COALESCE(c.category::text, 'UNKNOWN')
    ORDER BY revenue DESC
  `);

  const list = rows.map((row) => ({
    category: row.category || "UNKNOWN",
    units: Number(row.units) || 0,
    revenue: Math.round(Number(row.revenue) || 0),
  }));
  const total = list.reduce((sum, row) => sum + row.revenue, 0);
  return list.map((row) => ({
    ...row,
    share: total > 0 ? Math.round((row.revenue / total) * 1000) / 10 : 0,
  }));
};

const couponsQuery = async (from, to) => {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      COALESCE(NULLIF(UPPER(p.coupon), ''), 'No coupon') AS code,
      COUNT(*)::int AS uses,
      COALESCE(SUM(p.discount), 0)::float AS discount,
      COALESCE(SUM(p.amount), 0)::float AS revenue
    FROM "Payment" p
    WHERE ${completedFilter(from, to)}
    GROUP BY COALESCE(NULLIF(UPPER(p.coupon), ''), 'No coupon')
    ORDER BY uses DESC, discount DESC
  `);

  return rows.map((row) => ({
    code: row.code || "No coupon",
    uses: Number(row.uses) || 0,
    discount: Math.round(Number(row.discount) || 0),
    revenue: Math.round(Number(row.revenue) || 0),
  }));
};

const paymentsQuery = async (from, to) => {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      COALESCE(NULLIF(LOWER(p.provider), ''), 'unknown') AS provider,
      COALESCE(NULLIF(LOWER(p.method), ''), 'unknown') AS method,
      COUNT(*)::int AS orders,
      COALESCE(SUM(p.amount), 0)::float AS revenue
    FROM "Payment" p
    WHERE ${completedFilter(from, to)}
    GROUP BY 1, 2
    ORDER BY revenue DESC
  `);

  return rows.map((row) => ({
    provider: row.provider || "unknown",
    method: row.method || "unknown",
    orders: Number(row.orders) || 0,
    revenue: Math.round(Number(row.revenue) || 0),
  }));
};

const recentQuery = async (from, to) => {
  const payments = await prisma.payment.findMany({
    where: {
      status: { in: COMPLETED_STATUSES },
      createdAt: { gte: from, lt: to },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return payments.map((payment) => ({
    id: payment.id,
    orderId: payment.orderId,
    email: payment.email,
    name: payment.name,
    amount: Math.round(Number(payment.amount) || 0),
    method: payment.method,
    provider: payment.provider,
    status: payment.status,
    coupon: payment.coupon,
    createdAt: payment.createdAt,
    itemCount: Array.isArray(payment.items) ? payment.items.length : 0,
  }));
};

/**
 * GET /api/admin/analytics
 *
 * Query: `from`, `to` (YYYY-MM-DD, inclusive) and `interval`
 * (day|week|month|year). All queries are parameterised and run in parallel to
 * keep latency low; the interval is allow-listed before it reaches SQL.
 */
export const getAnalytics = async (req, res) => {
  try {
    const parsed = parseAnalyticsParams(req.query);
    if (parsed.error) {
      return res.status(400).json({ success: false, message: parsed.error });
    }

    const { interval, from, to, fromDate, toDate, previousFrom, previousTo } =
      parsed.value;

    const [
      series,
      summary,
      previousSummary,
      topProducts,
      categories,
      coupons,
      payments,
      recent,
    ] = await Promise.all([
      seriesQuery({ interval, from, to }),
      summaryQuery(from, to),
      summaryQuery(previousFrom, previousTo),
      topProductsQuery(from, to),
      categoriesQuery(from, to),
      couponsQuery(from, to),
      paymentsQuery(from, to),
      recentQuery(from, to),
    ]);

    const couponRows = coupons.filter((row) => row.code !== "No coupon");
    const unitsSold = categories.reduce((sum, row) => sum + row.units, 0);

    return res.status(200).json({
      success: true,
      range: {
        from: isoDay(fromDate),
        to: isoDay(toDate),
        interval,
        days: Math.round((to - from) / DAY_MS),
      },
      previousRange: {
        from: isoDay(previousFrom),
        to: isoDay(new Date(previousTo.getTime() - DAY_MS)),
      },
      summary: {
        ...summary,
        unitsSold,
        previous: previousSummary,
        growth: {
          revenue: pctChange(summary.revenue, previousSummary.revenue),
          orders: pctChange(summary.orders, previousSummary.orders),
          aov: pctChange(summary.aov, previousSummary.aov),
        },
      },
      discounts: {
        total: summary.discount,
        couponOrders: couponRows.reduce((sum, row) => sum + row.uses, 0),
        couponRevenue: couponRows.reduce((sum, row) => sum + row.revenue, 0),
        couponSavings: couponRows.reduce((sum, row) => sum + row.discount, 0),
      },
      series,
      topProducts,
      categories,
      coupons,
      payments,
      recent,
    });
  } catch (error) {
    return sendServerError(res, error, "Sales analytics are unavailable right now");
  }
};
