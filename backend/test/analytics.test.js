import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import {
  ANALYTICS_INTERVALS,
  bucketStart,
  buildBuckets,
  parseAnalyticsParams,
  pctChange,
} from "../src/controller/analytics/analyticsController.js";

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const getJson = async (path, headers = {}) => {
  const res = await fetch(`${baseUrl}${path}`, { headers });
  return { status: res.status, body: await res.json() };
};

const adminHeaders = () => {
  if (!process.env.USERSECRETKEY) return null;
  const token = jwt.sign(
    { id: "test-admin", role: "ADMIN" },
    process.env.USERSECRETKEY,
    { expiresIn: "5m" },
  );
  return { Authorization: `Bearer ${token}` };
};

describe("parseAnalyticsParams", () => {
  it("fills a safe 30 day default", () => {
    const { value } = parseAnalyticsParams({});
    assert.equal(ANALYTICS_INTERVALS.includes(value.interval), true);
    assert.equal(value.interval, "day");
    const days = Math.round((value.to - value.from) / (24 * 60 * 60 * 1000));
    assert.equal(days, 30);
    assert.equal(value.toDate >= value.fromDate, true);
  });

  it("accepts explicit dates and computes the previous period", () => {
    const { value } = parseAnalyticsParams({
      from: "2026-01-01",
      to: "2026-01-10",
      interval: "day",
    });
    assert.equal(value.from.toISOString(), "2026-01-01T00:00:00.000Z");
    // `to` is inclusive, so the exclusive bound is the next midnight.
    assert.equal(value.to.toISOString(), "2026-01-11T00:00:00.000Z");
    assert.equal(value.previousTo.toISOString(), "2026-01-01T00:00:00.000Z");
    assert.equal(value.previousFrom.toISOString(), "2025-12-22T00:00:00.000Z");
  });

  it("rejects an unknown interval", () => {
    const { error } = parseAnalyticsParams({ interval: "hour" });
    assert.match(error, /Interval/);
  });

  it("rejects invalid and inverted dates", () => {
    assert.match(parseAnalyticsParams({ from: "not-a-date" }).error, /invalid/i);
    assert.match(
      parseAnalyticsParams({ from: "2026-02-01", to: "2026-01-01" }).error,
      /cannot be after/,
    );
  });

  it("caps the range at five years", () => {
    const { error } = parseAnalyticsParams({
      from: "2019-01-01",
      to: "2026-01-01",
    });
    assert.match(error, /five years/);
  });
});

describe("bucket helpers", () => {
  it("aligns a week to Monday", () => {
    // 2026-01-01 is a Thursday.
    const start = bucketStart(new Date("2026-01-01T00:00:00Z"), "week");
    assert.equal(start.toISOString(), "2025-12-29T00:00:00.000Z");
  });

  it("aligns month and year", () => {
    assert.equal(
      bucketStart(new Date("2026-06-17T00:00:00Z"), "month").toISOString(),
      "2026-06-01T00:00:00.000Z",
    );
    assert.equal(
      bucketStart(new Date("2026-06-17T00:00:00Z"), "year").toISOString(),
      "2026-01-01T00:00:00.000Z",
    );
  });

  it("builds a gap-free day range including the final day", () => {
    const buckets = buildBuckets(
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-01-04T00:00:00Z"),
      "day",
    );
    assert.deepEqual(
      buckets.map((b) => b.toISOString().slice(0, 10)),
      ["2026-01-01", "2026-01-02", "2026-01-03"],
    );
  });

  it("builds weekly and monthly buckets", () => {
    const weeks = buildBuckets(
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-01-29T00:00:00Z"),
      "week",
    );
    assert.equal(weeks.length, 5);

    const months = buildBuckets(
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-04-01T00:00:00Z"),
      "month",
    );
    assert.equal(months.length, 3);
  });

  it("ignores an invalid interval", () => {
    assert.deepEqual(
      buildBuckets(new Date(), new Date(), "hour"),
      [],
    );
  });
});

describe("pctChange", () => {
  it("computes rounded growth", () => {
    assert.equal(pctChange(150, 100), 50);
    assert.equal(pctChange(80, 100), -20);
    assert.equal(pctChange(100, 0), null);
    assert.equal(pctChange(0, 0), 0);
  });
});

describe("analytics route protection", () => {
  it("requires a token", async () => {
    const { status } = await getJson("/api/admin/analytics");
    assert.equal(status, 401);
  });

  it("rejects a non-admin token", { skip: !process.env.USERSECRETKEY }, async () => {
    const token = jwt.sign(
      { id: "u1", role: "USER" },
      process.env.USERSECRETKEY,
      { expiresIn: "5m" },
    );
    const { status } = await getJson("/api/admin/analytics", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(status, 403);
  });

  it("validates query params", { skip: !process.env.USERSECRETKEY }, async () => {
    const { status, body } = await getJson(
      "/api/admin/analytics?interval=hour",
      adminHeaders(),
    );
    assert.equal(status, 400);
    assert.match(body.message, /Interval/);
  });
});

describe("analytics with a mocked database", { skip: !process.env.USERSECRETKEY }, () => {
  const originalQueryRaw = prisma.$queryRaw;
  const originalPayment = prisma.payment;
  const state = {};
  let summaryCalls = 0;

  const textOf = (query) => (query?.strings ? query.strings.join(" ") : "");

  beforeEach(() => {
    summaryCalls = 0;
    Object.assign(state, {
      seriesRows: [],
      summary: {
        revenue: 0,
        orders: 0,
        subtotal: 0,
        discount: 0,
        shipping: 0,
        aov: 0,
      },
      previousSummary: {
        revenue: 0,
        orders: 0,
        subtotal: 0,
        discount: 0,
        shipping: 0,
        aov: 0,
      },
      topProducts: [],
      categories: [],
      coupons: [],
      payments: [],
      recent: [],
    });

    prisma.$queryRaw = async (query) => {
      const text = textOf(query);
      if (/date_trunc/i.test(text)) return state.seriesRows;
      if (/AS aov/i.test(text)) {
        summaryCalls += 1;
        return summaryCalls === 1 ? [state.summary] : [state.previousSummary];
      }
      if (/GROUP BY item->>'id'/i.test(text)) return state.topProducts;
      if (/GROUP BY COALESCE\(c\.category/i.test(text)) {
        return state.categories;
      }
      if (/NULLIF\(UPPER\(p\.coupon\)/i.test(text)) return state.coupons;
      if (/AS provider/i.test(text)) return state.payments;
      return [];
    };

    prisma.payment = {
      findMany: async () => state.recent,
    };
  });

  after(() => {
    prisma.$queryRaw = originalQueryRaw;
    prisma.payment = originalPayment;
  });

  it("returns aggregated totals, growth and a gap-free series", async () => {
    state.seriesRows = [
      {
        bucket: new Date("2026-01-01T00:00:00Z"),
        revenue: 500,
        orders: 2,
      },
    ];
    state.summary = {
      revenue: 1500,
      orders: 3,
      subtotal: 1700,
      discount: 200,
      shipping: 79,
      aov: 500,
    };
    state.previousSummary = {
      revenue: 1000,
      orders: 2,
      subtotal: 1200,
      discount: 100,
      shipping: 79,
      aov: 450,
    };
    state.categories = [
      { category: "MEN", units: 4, revenue: 1200 },
      { category: "WOMEN", units: 1, revenue: 300 },
    ];
    state.topProducts = [
      { id: "p1", name: "White Shirt", category: "MEN", units: 4, revenue: 1200 },
    ];
    state.coupons = [
      { code: "SHOPPER10", uses: 2, discount: 200, revenue: 900 },
      { code: "No coupon", uses: 1, discount: 0, revenue: 600 },
    ];
    state.payments = [
      { provider: "razorpay", method: "upi", orders: 2, revenue: 1000 },
      { provider: "cod", method: "cod", orders: 1, revenue: 500 },
    ];
    state.recent = [
      {
        id: "pay1",
        orderId: "ORD-1",
        email: "a@example.com",
        name: "Asha",
        amount: 500,
        method: "upi",
        provider: "razorpay",
        status: "PAID",
        coupon: "SHOPPER10",
        createdAt: new Date("2026-01-02T10:00:00Z"),
        items: [{ id: "p1", qty: 1 }],
      },
    ];

    const { status, body } = await getJson(
      "/api/admin/analytics?from=2026-01-01&to=2026-01-03&interval=day",
      adminHeaders(),
    );

    assert.equal(status, 200);
    assert.equal(body.range.from, "2026-01-01");
    assert.equal(body.range.to, "2026-01-03");
    assert.equal(body.range.days, 3);
    assert.equal(body.series.length, 3);
    assert.equal(body.series[0].revenue, 500);
    assert.equal(body.series[1].revenue, 0);

    assert.equal(body.summary.revenue, 1500);
    assert.equal(body.summary.orders, 3);
    assert.equal(body.summary.aov, 500);
    assert.equal(body.summary.unitsSold, 5);
    assert.equal(body.summary.growth.revenue, 50);
    assert.equal(body.summary.growth.orders, 50);
    assert.equal(body.summary.growth.aov, 11.1);

    assert.equal(body.topProducts[0].name, "White Shirt");
    assert.equal(body.categories[0].share, 80);
    assert.equal(body.discounts.total, 200);
    assert.equal(body.discounts.couponOrders, 2);
    assert.equal(body.discounts.couponSavings, 200);
    assert.equal(body.recent[0].itemCount, 1);
  });

  it("returns zeroed analytics when there are no payments", async () => {
    const { status, body } = await getJson(
      "/api/admin/analytics?from=2026-01-01&to=2026-01-02&interval=day",
      adminHeaders(),
    );

    assert.equal(status, 200);
    assert.equal(body.summary.revenue, 0);
    assert.equal(body.summary.orders, 0);
    assert.equal(body.summary.aov, 0);
    assert.equal(body.summary.growth.revenue, 0);
    assert.deepEqual(body.topProducts, []);
    assert.deepEqual(body.recent, []);
    assert.equal(body.series.length, 2);
    assert.equal(body.series.every((point) => point.revenue === 0), true);
  });
});

const hasLive = Boolean(process.env.DATABASE_URL && process.env.USERSECRETKEY);

describe(
  "live analytics accuracy",
  { skip: !hasLive && "no DATABASE_URL or USERSECRETKEY" },
  () => {
    // A date window far in the past keeps this run isolated from real orders.
    const FROM = "2001-02-01";
    const TO = "2001-02-03";
    const orderIds = [];
    let product = null;

    before(async () => {
      product = await prisma.clothes.findFirst();
    });

    after(async () => {
      if (orderIds.length) {
        await prisma.payment.deleteMany({
          where: { orderId: { in: orderIds } },
        });
      }
    });

    it("aggregates real rows and excludes incomplete payments", async () => {
      if (!product) return; // nothing to attribute line items to

      const stamp = `analytics-live-${Date.now()}`;
      const make = (n, overrides) => ({
        orderId: `${stamp}-${n}`,
        shipping: 0,
        items: [
          {
            id: product.id,
            name: product.name,
            price: 100,
            originalPrice: 100,
            qty: n,
            lineTotal: overrides.amount,
          },
        ],
        ...overrides,
      });

      const rows = [
        make(1, {
          amount: 1000,
          subtotal: 1100,
          discount: 100,
          coupon: "SHOPPER10",
          status: "PAID",
          provider: "razorpay",
          method: "upi",
          createdAt: new Date("2001-02-01T10:00:00Z"),
        }),
        make(2, {
          amount: 500,
          subtotal: 500,
          discount: 0,
          coupon: null,
          status: "PENDING",
          provider: "cod",
          method: "cod",
          createdAt: new Date("2001-02-02T10:00:00Z"),
        }),
        make(3, {
          amount: 900,
          subtotal: 900,
          discount: 0,
          coupon: null,
          status: "FAILED",
          provider: "razorpay",
          method: "card",
          createdAt: new Date("2001-02-02T11:00:00Z"),
        }),
        make(4, {
          amount: 700,
          subtotal: 700,
          discount: 0,
          coupon: null,
          status: "CREATED",
          provider: "razorpay",
          method: "upi",
          createdAt: new Date("2001-02-03T10:00:00Z"),
        }),
      ];

      try {
        await prisma.payment.createMany({ data: rows });
        orderIds.push(...rows.map((row) => row.orderId));

        const res = await fetch(
          `${baseUrl}/api/admin/analytics?from=${FROM}&to=${TO}&interval=day`,
          { headers: adminHeaders() },
        );
        const body = await res.json();

        assert.equal(res.status, 200);
        assert.equal(body.summary.revenue, 1500);
        assert.equal(body.summary.orders, 2);
        assert.equal(body.summary.aov, 750);
        assert.equal(body.summary.discount, 100);
        assert.equal(body.summary.unitsSold, 3);
        assert.equal(body.series.length, 3);
        assert.equal(body.topProducts[0].units, 3);
        assert.equal(
          body.coupons.find((row) => row.code === "SHOPPER10")?.uses,
          1,
        );
        assert.equal(
          body.payments.find((row) => row.provider === "razorpay")?.revenue,
          1000,
        );
        assert.equal(
          body.payments.find((row) => row.provider === "cod")?.revenue,
          500,
        );
        assert.equal(body.recent.length, 2);
      } finally {
        await prisma.payment.deleteMany({
          where: { orderId: { in: orderIds } },
        });
      }
    });
  },
);
