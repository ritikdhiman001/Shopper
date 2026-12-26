import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import {
  allowedNextStatuses,
  describeOrderEvent,
  normaliseShipmentInput,
  normaliseTrackingUrl,
  resolveOrderTransition,
  serialiseOrder,
  shipmentTimestampPatch,
  shipmentUnchanged,
} from "../src/lib/orders.js";
import {
  buildOrderStatusEmail,
  emailOutboxEnabled,
  queueEmail,
  queueOrderStatusEmail,
} from "../src/lib/emailOutbox.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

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

const tokenFor = (id = "admin-1", role = "ADMIN") =>
  jwt.sign({ id, role }, process.env.USERSECRETKEY, { expiresIn: "1h" });

const json = async (path, { method = "GET", body, token } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const orderRow = (overrides = {}) => ({
  id: "order-1",
  orderNumber: "SHP-20261226-ABC123",
  checkoutId: "ORD-1",
  userId: "user-1",
  email: "asha@example.com",
  customerName: "Asha Rao",
  phone: "9876543210",
  address: "12 Market Road",
  city: "Pune",
  state: "MH",
  zip: "411001",
  status: "PROCESSING",
  courierName: null,
  trackingNumber: null,
  trackingUrl: null,
  estimatedDelivery: null,
  shippedAt: null,
  deliveredAt: null,
  subtotal: 800,
  discount: 0,
  shipping: 79,
  total: 879,
  coupon: null,
  paymentMethod: "cod",
  paymentStatus: "PENDING",
  paymentProvider: "cod",
  razorpayPaymentId: null,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
  items: [],
  events: [],
  ...overrides,
});

const patchPrisma = (patch) => {
  const restore = {};
  for (const [model, value] of Object.entries(patch)) {
    restore[model] = prisma[model];
    prisma[model] = value;
  }
  return () => {
    for (const [model, value] of Object.entries(restore)) prisma[model] = value;
  };
};

let restore = () => {};
afterEach(() => {
  restore();
  restore = () => {};
});

describe("order flow with PACKED", () => {
  it("moves PROCESSING -> PACKED -> SHIPPED", () => {
    assert.equal(resolveOrderTransition("PROCESSING", "PACKED"), "PACKED");
    assert.equal(resolveOrderTransition("PACKED", "SHIPPED"), "SHIPPED");
    assert.equal(resolveOrderTransition("CONFIRMED", "PACKED"), "PACKED");
  });

  it("refuses backwards moves out of PACKED", () => {
    assert.equal(resolveOrderTransition("PACKED", "PROCESSING"), null);
    assert.equal(resolveOrderTransition("SHIPPED", "PACKED"), null);
  });

  it("lists valid next statuses for the admin UI", () => {
    const next = allowedNextStatuses("PROCESSING");
    assert.deepEqual(next, [
      "PACKED",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
    ]);
    assert.deepEqual(allowedNextStatuses("DELIVERED"), []);
    assert.deepEqual(allowedNextStatuses("CANCELLED"), []);
  });
});

describe("shipment input validation", () => {
  it("accepts a complete shipment and trims values", () => {
    const parsed = normaliseShipmentInput({
      courierName: "  Blue Dart ",
      trackingNumber: " BD-123 ",
      trackingUrl: "https://track.example.com/BD-123",
      estimatedDelivery: "2026-12-30",
    });
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.data.courierName, "Blue Dart");
    assert.equal(parsed.data.trackingNumber, "BD-123");
    assert.match(parsed.data.trackingUrl, /^https:\/\/track\.example\.com/);
    assert.equal(parsed.data.estimatedDelivery.toISOString().slice(0, 10), "2026-12-30");
  });

  it("rejects a courier without a tracking number", () => {
    const parsed = normaliseShipmentInput({ courierName: "Blue Dart" });
    assert.match(parsed.error, /together/i);
  });

  it("rejects unsafe tracking URLs", () => {
    assert.match(normaliseTrackingUrl("javascript:alert(1)").error, /http/i);
    assert.match(normaliseTrackingUrl("not a url").error, /valid/i);
    assert.equal(normaliseTrackingUrl("").url, null);
  });

  it("rejects an invalid delivery date", () => {
    const parsed = normaliseShipmentInput({ estimatedDelivery: "not-a-date" });
    assert.match(parsed.error, /date/i);
  });

  it("detects unchanged shipment data (no duplicate event)", () => {
    const existing = {
      courierName: "Blue Dart",
      trackingNumber: "BD-1",
      trackingUrl: "https://x.test/1",
      estimatedDelivery: new Date("2026-12-30T00:00:00Z"),
    };
    const same = {
      courierName: "Blue Dart",
      trackingNumber: "BD-1",
      trackingUrl: "https://x.test/1",
      estimatedDelivery: new Date("2026-12-30T00:00:00Z"),
    };
    assert.equal(shipmentUnchanged(existing, same), true);
    assert.equal(shipmentUnchanged(existing, { ...same, trackingNumber: "BD-2" }), false);
  });
});

describe("tracking serialisation", () => {
  it("exposes the shipment block and event descriptions", () => {
    const result = serialiseOrder(
      orderRow({
        status: "SHIPPED",
        courierName: "Blue Dart",
        trackingNumber: "BD-1",
        trackingUrl: "https://x.test/1",
        estimatedDelivery: new Date("2026-12-30T00:00:00Z"),
        shippedAt: new Date("2026-12-26T00:00:00Z"),
        events: [
          {
            id: "e1",
            status: "SHIPPED",
            message: "Shipped via Blue Dart · BD-1.",
            actor: "ADMIN",
            createdAt: new Date("2026-12-26T00:00:00Z"),
          },
        ],
      }),
    );
    assert.equal(result.shipment.courierName, "Blue Dart");
    assert.equal(result.shipment.trackingNumber, "BD-1");
    assert.ok(result.shipment.shippedAt instanceof Date);
    assert.equal(result.events[0].description, "Shipped via Blue Dart · BD-1.");
  });

  it("describes each stage with a meaningful message", () => {
    assert.match(describeOrderEvent("PACKED"), /packed/i);
    assert.match(
      describeOrderEvent("SHIPPED", { courierName: "DHL", trackingNumber: "D1" }),
      /DHL/,
    );
    assert.match(describeOrderEvent("DELIVERED"), /delivered/i);
  });

  it("stamps shipment timestamps once", () => {
    const shipped = shipmentTimestampPatch("SHIPPED", {});
    assert.ok(shipped.shippedAt instanceof Date);
    assert.equal(shipped.deliveredAt, undefined);

    const delivered = shipmentTimestampPatch("DELIVERED", {
      shippedAt: new Date("2026-12-26T00:00:00Z"),
    });
    assert.equal(delivered.shippedAt, undefined);
    assert.ok(delivered.deliveredAt instanceof Date);
  });
});

describe("admin status update adds tracking metadata", () => {
  it("stamps shippedAt and writes an event for SHIPPED", async () => {
    let updateData = null;
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow({ status: "PACKED", courierName: "Blue Dart", trackingNumber: "BD-1" }),
        update: async ({ data }) => {
          updateData = data;
          return orderRow({
            ...data,
            status: "SHIPPED",
            events: [{ id: "e1", status: "SHIPPED", message: data.events.create.message, actor: "ADMIN", createdAt: new Date() }],
          });
        },
      },
    });

    const res = await json("/api/admin/orders/order-1/status", {
      method: "PUT",
      body: { status: "SHIPPED" },
      token: tokenFor(),
    });

    assert.equal(res.status, 200);
    assert.equal(updateData.status, "SHIPPED");
    assert.ok(updateData.shippedAt instanceof Date);
    assert.match(updateData.events.create.message, /Blue Dart/);
  });

  it("stamps deliveredAt when delivered", async () => {
    let updateData = null;
    restore = patchPrisma({
      order: {
        findUnique: async () =>
          orderRow({ status: "OUT_FOR_DELIVERY", shippedAt: new Date("2026-12-20T00:00:00Z") }),
        update: async ({ data }) => {
          updateData = data;
          return orderRow({ ...data, status: "DELIVERED", events: [] });
        },
      },
    });

    const res = await json("/api/admin/orders/order-1/status", {
      method: "PUT",
      body: { status: "DELIVERED" },
      token: tokenFor(),
    });

    assert.equal(res.status, 200);
    assert.equal(updateData.shippedAt, undefined);
    assert.ok(updateData.deliveredAt instanceof Date);
  });

  it("rejects an invalid transition", async () => {
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow({ status: "SHIPPED" }),
        update: async () => orderRow(),
      },
    });
    const res = await json("/api/admin/orders/order-1/status", {
      method: "PUT",
      body: { status: "PROCESSING" },
      token: tokenFor(),
    });
    assert.equal(res.status, 409);
  });
});

describe("shipment update endpoint", () => {
  it("requires an admin token", async () => {
    const anonymous = await json("/api/admin/orders/order-1/shipment", {
      method: "PUT",
      body: { courierName: "Blue Dart", trackingNumber: "BD-1" },
    });
    assert.equal(anonymous.status, 401);

    const customer = await json("/api/admin/orders/order-1/shipment", {
      method: "PUT",
      body: { courierName: "Blue Dart", trackingNumber: "BD-1" },
      token: tokenFor("user-1", "USER"),
    });
    assert.equal(customer.status, 403);
  });

  it("returns 404 for an unknown order", async () => {
    restore = patchPrisma({ order: { findUnique: async () => null } });
    const res = await json("/api/admin/orders/nope/shipment", {
      method: "PUT",
      body: { courierName: "Blue Dart", trackingNumber: "BD-1" },
      token: tokenFor(),
    });
    assert.equal(res.status, 404);
  });

  it("saves courier, tracking link and ETA and appends an event", async () => {
    let updateData = null;
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow({ status: "PROCESSING" }),
        update: async ({ data }) => {
          updateData = data;
          return orderRow({
            ...data,
            events: [{ id: "e1", status: "PROCESSING", message: data.events.create.message, actor: "ADMIN", createdAt: new Date() }],
          });
        },
      },
    });

    const res = await json("/api/admin/orders/order-1/shipment", {
      method: "PUT",
      body: {
        courierName: "Blue Dart",
        trackingNumber: "BD-9",
        trackingUrl: "https://track.example.com/BD-9",
        estimatedDelivery: "2026-12-31",
      },
      token: tokenFor(),
    });

    assert.equal(res.status, 200);
    assert.equal(updateData.courierName, "Blue Dart");
    assert.equal(updateData.trackingNumber, "BD-9");
    assert.match(updateData.trackingUrl, /track\.example\.com/);
    assert.ok(updateData.estimatedDelivery instanceof Date);
    assert.match(updateData.events.create.message, /BD-9/);
    assert.equal(res.body.data.shipment.trackingNumber, "BD-9");
  });

  it("rejects an unsafe tracking URL without writing", async () => {
    let updateCalled = false;
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow(),
        update: async () => {
          updateCalled = true;
          return orderRow();
        },
      },
    });
    const res = await json("/api/admin/orders/order-1/shipment", {
      method: "PUT",
      body: { courierName: "Blue Dart", trackingNumber: "BD-1", trackingUrl: "javascript:alert(1)" },
      token: tokenFor(),
    });
    assert.equal(res.status, 400);
    assert.equal(updateCalled, false);
  });

  it("does not append a duplicate event for an unchanged shipment", async () => {
    let updateCalled = false;
    const existing = orderRow({
      courierName: "Blue Dart",
      trackingNumber: "BD-1",
      trackingUrl: "https://x.test/1",
      estimatedDelivery: new Date("2026-12-30T00:00:00Z"),
    });
    restore = patchPrisma({
      order: {
        findUnique: async () => existing,
        update: async () => {
          updateCalled = true;
          return existing;
        },
      },
    });

    const res = await json("/api/admin/orders/order-1/shipment", {
      method: "PUT",
      body: {
        courierName: "Blue Dart",
        trackingNumber: "BD-1",
        trackingUrl: "https://x.test/1",
        estimatedDelivery: "2026-12-30",
      },
      token: tokenFor(),
    });

    assert.equal(res.status, 200);
    assert.equal(updateCalled, false);
    assert.match(res.body.message, /up to date/i);
  });

  it("refuses shipment edits on a cancelled order", async () => {
    restore = patchPrisma({
      order: { findUnique: async () => orderRow({ status: "CANCELLED" }) },
    });
    const res = await json("/api/admin/orders/order-1/shipment", {
      method: "PUT",
      body: { courierName: "Blue Dart", trackingNumber: "BD-1" },
      token: tokenFor(),
    });
    assert.equal(res.status, 409);
  });
});

describe("email outbox", () => {
  afterEach(() => {
    delete process.env.EMAIL_OUTBOX_FORCE;
  });

  it("is disabled during tests unless forced", () => {
    assert.equal(emailOutboxEnabled(), false);
    process.env.EMAIL_OUTBOX_FORCE = "1";
    assert.equal(emailOutboxEnabled(), true);
  });

  it("builds a shipment email with tracking details", () => {
    const built = buildOrderStatusEmail(
      {
        id: "order-1",
        orderNumber: "SHP-1",
        customerName: "Asha",
        shipment: {
          courierName: "Blue Dart",
          trackingNumber: "BD-1",
          trackingUrl: "https://x.test/1",
          estimatedDelivery: "2026-12-30T00:00:00Z",
        },
      },
      "SHIPPED",
    );
    assert.equal(built.type, "ORDER_SHIPPED");
    assert.match(built.body, /Blue Dart/);
    assert.match(built.body, /BD-1/);
    assert.match(built.subject, /shipped/i);
  });

  it("enqueues once and swallows a duplicate (P2002)", async () => {
    process.env.EMAIL_OUTBOX_FORCE = "1";
    let calls = 0;
    restore = patchPrisma({
      emailLog: {
        create: async ({ data }) => {
          calls += 1;
          if (calls === 2) {
            const error = new Error("Unique constraint failed");
            error.code = "P2002";
            throw error;
          }
          return { id: data.dedupeKey, ...data };
        },
      },
    });

    const order = orderRow({ status: "SHIPPED", courierName: "Blue Dart", trackingNumber: "BD-1" });
    const first = await queueOrderStatusEmail(order, "SHIPPED");
    const second = await queueOrderStatusEmail(order, "SHIPPED");
    assert.ok(first);
    assert.equal(second, null);
    assert.equal(calls, 2);
  });

  it("skips email for statuses that are not shipment or delivery", async () => {
    process.env.EMAIL_OUTBOX_FORCE = "1";
    const result = await queueOrderStatusEmail(orderRow(), "PROCESSING");
    assert.equal(result, null);
  });

  it("skips when the order has no email address", async () => {
    process.env.EMAIL_OUTBOX_FORCE = "1";
    const result = await queueOrderStatusEmail(orderRow({ email: null }), "SHIPPED");
    assert.equal(result, null);
  });

  it("rejects unknown email types", async () => {
    process.env.EMAIL_OUTBOX_FORCE = "1";
    const result = await queueEmail({ type: "SPAM", recipient: "a@b.com", subject: "Hi" });
    assert.equal(result, null);
  });
});

describe("guest tracking privacy", () => {
  it("requires both order number and email", async () => {
    const res = await json("/api/orders/track?orderNumber=SHP-1");
    assert.equal(res.status, 400);
  });

  it("returns 404 when the email does not match the order", async () => {
    let where = null;
    restore = patchPrisma({
      order: {
        findFirst: async (args) => {
          where = args.where;
          return null;
        },
      },
    });
    const res = await json(
      "/api/orders/track?orderNumber=SHP-1&email=wrong@example.com",
    );
    assert.equal(res.status, 404);
    assert.deepEqual(where, { orderNumber: "SHP-1", email: "wrong@example.com" });
  });

  it("scopes signed-in order reads to the owner", async () => {
    let where = null;
    restore = patchPrisma({
      order: {
        findFirst: async (args) => {
          where = args.where;
          return null;
        },
      },
    });
    const res = await json("/api/orders/order-1", { token: tokenFor("user-9", "USER") });
    assert.equal(res.status, 404);
    assert.deepEqual(where, { id: "order-1", userId: "user-9" });
  });
});
