import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import { parseNotificationQuery } from "../src/controller/notifications/notificationController.js";
import { applyPaymentOutcome } from "../src/controller/payment/razorpayController.js";
import { notify } from "../src/lib/notifications.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";
// The hooks are exercised below, so notifications must not be suppressed.
process.env.NOTIFICATIONS_FORCE = "1";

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

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const json = async (path, { method = "GET", body, token } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? auth(token) : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const notificationRow = (overrides = {}) => ({
  id: "notif-1",
  type: "NEW_ORDER",
  title: "New order placed",
  message: "Order ORD-1 for ₹1,000 via cash on delivery.",
  link: "/admin/sales",
  data: { orderId: "ORD-1" },
  isRead: false,
  dedupeKey: "order:ORD-1",
  createdAt: new Date("2026-04-01T10:00:00Z"),
  ...overrides,
});

/** Swaps one or more prisma models and restores them afterwards. */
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

describe("parseNotificationQuery", () => {
  it("defaults to the first page of all notifications", () => {
    assert.deepEqual(parseNotificationQuery({}), {
      status: "all",
      type: null,
      page: 1,
      limit: 20,
    });
  });

  it("accepts status and type filters", () => {
    assert.deepEqual(parseNotificationQuery({ status: "unread", type: "new_order" }), {
      status: "unread",
      type: "NEW_ORDER",
      page: 1,
      limit: 20,
    });
  });

  it("caps the limit and ignores bad page numbers", () => {
    const parsed = parseNotificationQuery({ page: "-3", limit: "999" });
    assert.equal(parsed.page, 1);
    assert.equal(parsed.limit, 50);
  });

  it("rejects an unknown status or type", () => {
    assert.match(parseNotificationQuery({ status: "junk" }).error, /Status/);
    assert.match(parseNotificationQuery({ type: "junk" }).error, /type/);
  });

  it("treats type=all as no type filter", () => {
    assert.equal(parseNotificationQuery({ type: "all" }).type, null);
  });
});

describe("notify helper", () => {
  let restore = () => {};

  beforeEach(() => {
    process.env.NOTIFICATIONS_FORCE = "1";
  });

  afterEach(() => {
    restore();
    restore = () => {};
  });

  it("persists a sanitised notification", async () => {
    let created = null;
    restore = patchPrisma({
      notification: {
        create: async ({ data }) => {
          created = data;
          return notificationRow(data);
        },
      },
    });

    await notify({
      type: "NEW_ORDER",
      title: "  New \n order  ",
      message: "Order  ORD-1   placed",
      link: "/admin/sales",
      data: { orderId: "ORD-1" },
      dedupeKey: "order:ORD-1",
    });

    assert.equal(created.title, "New order");
    assert.equal(created.message, "Order ORD-1 placed");
    assert.equal(created.type, "NEW_ORDER");
    assert.equal(created.dedupeKey, "order:ORD-1");
    assert.deepEqual(created.data, { orderId: "ORD-1" });
  });

  it("swallows a duplicate dedupe key", async () => {
    restore = patchPrisma({
      notification: {
        create: async () => {
          const error = new Error("Unique constraint failed");
          error.code = "P2002";
          throw error;
        },
      },
    });

    assert.equal(
      await notify({ type: "NEW_ORDER", title: "t", message: "m", dedupeKey: "k" }),
      null,
    );
  });

  it("never throws when persistence fails", async () => {
    restore = patchPrisma({
      notification: {
        create: async () => {
          throw new Error("database is down");
        },
      },
    });

    assert.equal(await notify({ type: "NEW_ORDER", title: "t", message: "m" }), null);
  });

  it("ignores an unknown notification type", async () => {
    let called = false;
    restore = patchPrisma({
      notification: {
        create: async () => {
          called = true;
          return notificationRow();
        },
      },
    });

    assert.equal(await notify({ type: "NOPE", title: "t", message: "m" }), null);
    assert.equal(called, false);
  });

  it("does nothing when notifications are disabled", async () => {
    delete process.env.NOTIFICATIONS_FORCE;
    let called = false;
    restore = patchPrisma({
      notification: {
        create: async () => {
          called = true;
          return notificationRow();
        },
      },
    });

    assert.equal(await notify({ type: "NEW_ORDER", title: "t", message: "m" }), null);
    assert.equal(called, false);
    process.env.NOTIFICATIONS_FORCE = "1";
  });
});

describe("notification API authorization", () => {
  it("rejects requests without a token", async () => {
    for (const [path, method] of [
      ["/api/admin/notifications", "GET"],
      ["/api/admin/notifications/unread-count", "GET"],
      ["/api/admin/notifications/read-all", "PUT"],
      ["/api/admin/notifications/notif-1", "DELETE"],
    ]) {
      const res = await json(path, { method });
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  });

  it("rejects a non-admin customer", async () => {
    const token = tokenFor("user-1", "USER");
    const res = await json("/api/admin/notifications", { token });
    assert.equal(res.status, 403);
  });

  it("allows an admin", async () => {
    const restore = patchPrisma({
      notification: {
        findMany: async () => [notificationRow()],
        count: async () => 1,
      },
    });
    try {
      const res = await json("/api/admin/notifications", { token: tokenFor() });
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
    } finally {
      restore();
    }
  });
});

describe("notification API with mocked prisma", () => {
  let restore = () => {};

  afterEach(() => {
    restore();
    restore = () => {};
  });

  const adminToken = () => tokenFor();

  it("lists with filters and pagination plus unread count", async () => {
    let findArgs = null;
    restore = patchPrisma({
      notification: {
        findMany: async (args) => {
          findArgs = args;
          return [notificationRow(), notificationRow({ id: "notif-2" })];
        },
        count: async ({ where } = {}) => {
          if (where?.type) return 2;
          if (where?.isRead === false) return 7;
          return 2;
        },
      },
    });

    const res = await json(
      "/api/admin/notifications?status=unread&type=NEW_ORDER&page=2&limit=5",
      { token: adminToken() },
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.unreadCount, 7);
    assert.equal(res.body.pagination.page, 2);
    assert.equal(res.body.pagination.limit, 5);
    assert.equal(res.body.pagination.total, 2);
    assert.deepEqual(findArgs.where, { isRead: false, type: "NEW_ORDER" });
    assert.equal(findArgs.skip, 5);
    assert.equal(findArgs.take, 5);
  });

  it("returns 400 for an invalid filter", async () => {
    restore = patchPrisma({ notification: {} });
    const res = await json("/api/admin/notifications?status=junk", {
      token: adminToken(),
    });
    assert.equal(res.status, 400);
  });

  it("returns the unread count", async () => {
    restore = patchPrisma({
      notification: { count: async () => 4 },
    });
    const res = await json("/api/admin/notifications/unread-count", {
      token: adminToken(),
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.count, 4);
  });

  it("marks one notification read", async () => {
    let updated = null;
    restore = patchPrisma({
      notification: {
        update: async ({ where, data }) => {
          updated = { where, data };
          return notificationRow({ id: where.id, isRead: data.isRead });
        },
      },
    });

    const res = await json("/api/admin/notifications/notif-1", {
      method: "PUT",
      body: { isRead: true },
      token: adminToken(),
    });

    assert.equal(res.status, 200);
    assert.deepEqual(updated, { where: { id: "notif-1" }, data: { isRead: true } });
  });

  it("marks one notification unread", async () => {
    let data = null;
    restore = patchPrisma({
      notification: {
        update: async ({ data: d }) => {
          data = d;
          return notificationRow({ id: "notif-1", isRead: d.isRead });
        },
      },
    });

    const res = await json("/api/admin/notifications/notif-1", {
      method: "PUT",
      body: { isRead: false },
      token: adminToken(),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(data, { isRead: false });
  });

  it("rejects a non-boolean isRead", async () => {
    restore = patchPrisma({ notification: {} });
    const res = await json("/api/admin/notifications/notif-1", {
      method: "PUT",
      body: { isRead: "yes" },
      token: adminToken(),
    });
    assert.equal(res.status, 400);
  });

  it("returns 404 when the notification is missing", async () => {
    restore = patchPrisma({
      notification: {
        update: async () => {
          const error = new Error("Not found");
          error.code = "P2025";
          throw error;
        },
      },
    });
    const res = await json("/api/admin/notifications/notif-1", {
      method: "PUT",
      body: { isRead: true },
      token: adminToken(),
    });
    assert.equal(res.status, 404);
  });

  it("marks all notifications read", async () => {
    restore = patchPrisma({
      notification: {
        updateMany: async () => ({ count: 5 }),
      },
    });
    const res = await json("/api/admin/notifications/read-all", {
      method: "PUT",
      token: adminToken(),
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.updated, 5);
  });

  it("deletes one notification", async () => {
    let deletedId = null;
    restore = patchPrisma({
      notification: {
        delete: async ({ where }) => {
          deletedId = where.id;
          return notificationRow();
        },
      },
    });
    const res = await json("/api/admin/notifications/notif-9", {
      method: "DELETE",
      token: adminToken(),
    });
    assert.equal(res.status, 200);
    assert.equal(deletedId, "notif-9");
  });

  it("clears read notifications by default and everything with scope=all", async () => {
    const calls = [];
    restore = patchPrisma({
      notification: {
        deleteMany: async ({ where }) => {
          calls.push(where);
          return { count: 3 };
        },
      },
    });

    const readRes = await json("/api/admin/notifications", {
      method: "DELETE",
      token: adminToken(),
    });
    assert.equal(readRes.status, 200);
    assert.deepEqual(calls[0], { isRead: true });

    const allRes = await json("/api/admin/notifications?scope=all", {
      method: "DELETE",
      token: adminToken(),
    });
    assert.equal(allRes.status, 200);
    assert.deepEqual(calls[1], {});
  });
});

describe("notification hooks", () => {
  let restore = () => {};

  beforeEach(() => {
    process.env.NOTIFICATIONS_FORCE = "1";
  });

  afterEach(() => {
    restore();
    restore = () => {};
  });

  it("creates a NEW_REVIEW notification when a review is written", async () => {
    let created = null;
    restore = patchPrisma({
      clothes: {
        findUnique: async () => ({ id: "product-1", name: "Linen Shirt" }),
        findMany: async () => [],
      },
      review: {
        create: async ({ data }) => ({
          id: "review-1",
          ...data,
          status: "APPROVED",
          createdAt: new Date(),
          updatedAt: new Date(),
          user: { id: data.userId, name: "Asha Rao" },
        }),
      },
      notification: {
        create: async ({ data }) => {
          created = data;
          return notificationRow(data);
        },
      },
    });

    const res = await json("/api/clothes/product-1/reviews", {
      method: "POST",
      body: { rating: 4, comment: "Fits well and feels great." },
      token: tokenFor("user-9", "USER"),
    });

    assert.equal(res.status, 201);
    assert.equal(created.type, "NEW_REVIEW");
    assert.equal(created.dedupeKey, "review:review-1");
    assert.equal(created.link, "/admin/reviews");
    assert.match(created.message, /4-star review on Linen Shirt/);
  });

  it("creates a NEW_CUSTOMER notification when someone registers", async () => {
    let created = null;
    restore = patchPrisma({
      user: {
        create: async ({ data }) => ({
          id: "user-new",
          name: data.name,
          email: data.email,
          role: "USER",
        }),
      },
      notification: {
        create: async ({ data }) => {
          created = data;
          return notificationRow(data);
        },
      },
    });

    const res = await json("/api/register", {
      method: "POST",
      body: {
        name: "New Shopper",
        email: `new-${Date.now()}@example.com`,
        phone: "9876543210",
        address: "1 Test Street",
        password: "secret123",
      },
    });

    assert.equal(res.status, 201);
    assert.equal(created.type, "NEW_CUSTOMER");
    assert.equal(created.dedupeKey, "user:user-new");
    assert.equal(created.link, "/admin/users");
  });

  it("creates a PAYMENT_FAILED notification when a payment fails", async () => {
    let created = null;
    restore = patchPrisma({
      payment: {
        findUnique: async () => ({
          id: "pay-1",
          status: "CREATED",
          orderId: "ORD-9",
          amount: 1200,
        }),
        update: async ({ data }) => ({
          id: "pay-1",
          orderId: "ORD-9",
          amount: 1200,
          razorpayPaymentId: "pay_rzp",
          ...data,
        }),
      },
      notification: {
        create: async ({ data }) => {
          created = data;
          return notificationRow(data);
        },
      },
    });

    const outcome = await applyPaymentOutcome({
      paymentId: "pay-1",
      status: "FAILED",
      razorpayPaymentId: "pay_rzp",
      failureReason: "Card declined",
    });

    assert.equal(outcome.changed, true);
    assert.equal(created.type, "PAYMENT_FAILED");
    assert.equal(created.dedupeKey, "payment-failed:pay_rzp");
    assert.match(created.message, /Card declined/);
  });

  it("creates a NEW_ORDER notification for a cash on delivery order", async () => {
    let created = null;
    restore = patchPrisma({
      payment: {
        findUnique: async () => null,
        create: async ({ data }) => ({ id: "pay-1", ...data }),
        update: async ({ data }) => ({ id: "pay-1", ...data }),
      },
      clothes: {
        findMany: async () => [
          {
            id: "product-1",
            name: "Linen Shirt",
            price: 1000,
            discountPrice: 800,
            image: "x",
          },
        ],
      },
      order: {
        findUnique: async () => null,
        create: async ({ data }) => ({
          id: "order-1",
          items: [],
          events: [],
          ...data,
        }),
      },
      notification: {
        create: async ({ data }) => {
          created = data;
          return notificationRow(data);
        },
      },
    });

    const res = await json("/api/payments", {
      method: "POST",
      token: tokenFor("user-1", "USER"),
      body: {
        orderId: "ORD-COD-1",
        method: "cod",
        items: [{ id: "product-1", qty: 1 }],
      },
    });

    assert.equal(res.status, 201);
    assert.equal(created.type, "NEW_ORDER");
    assert.equal(created.dedupeKey, "order:ORD-COD-1");
    assert.equal(created.link, "/admin/orders");
  });
});
