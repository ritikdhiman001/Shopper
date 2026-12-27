import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { tokenFor as signToken } from "./helpers/tokens.js";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import {
  buildAdminOrderQuery,
  updateOrderStatus,
} from "../src/controller/order/orderController.js";
import {
  generateOrderNumber,
  resolveOrderTransition,
  serialiseOrder,
  ensureOrderFromPayment,
} from "../src/lib/orders.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";
// Order persistence is gated off in tests by default.
process.env.ORDERS_FORCE = "1";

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

const tokenFor = (id = "user-1", role = "USER") => signToken(id, role);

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
  orderNumber: "SHP-20260402-ABC123",
  checkoutId: "ORD-1",
  userId: "user-1",
  email: "asha@example.com",
  customerName: "Asha Rao",
  phone: "9876543210",
  address: "12 Market Road",
  city: "Pune",
  state: "MH",
  zip: "411001",
  status: "PLACED",
  subtotal: 800,
  discount: 0,
  shipping: 79,
  total: 879,
  coupon: null,
  paymentMethod: "cod",
  paymentStatus: "PENDING",
  paymentProvider: "cod",
  razorpayPaymentId: null,
  createdAt: new Date("2026-04-02T10:00:00Z"),
  updatedAt: new Date("2026-04-02T10:00:00Z"),
  items: [
    {
      id: "item-1",
      productId: "product-1",
      name: "Linen Shirt",
      image: "x",
      price: 800,
      originalPrice: 1000,
      qty: 1,
      lineTotal: 800,
    },
  ],
  events: [
    {
      id: "event-1",
      status: "PLACED",
      message: "Order placed",
      actor: "SYSTEM",
      createdAt: new Date("2026-04-02T10:00:00Z"),
    },
  ],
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

describe("order status transitions", () => {
  it("allows forward moves and skipping ahead", () => {
    assert.equal(resolveOrderTransition("PLACED", "CONFIRMED"), "CONFIRMED");
    assert.equal(resolveOrderTransition("PLACED", "SHIPPED"), "SHIPPED");
    assert.equal(resolveOrderTransition("PROCESSING", "DELIVERED"), "DELIVERED");
  });

  it("allows cancellation until delivery", () => {
    assert.equal(resolveOrderTransition("PLACED", "CANCELLED"), "CANCELLED");
    assert.equal(resolveOrderTransition("OUT_FOR_DELIVERY", "CANCELLED"), "CANCELLED");
  });

  it("refuses backwards, duplicate and terminal moves", () => {
    assert.equal(resolveOrderTransition("SHIPPED", "PLACED"), null);
    assert.equal(resolveOrderTransition("PLACED", "PLACED"), null);
    assert.equal(resolveOrderTransition("DELIVERED", "CANCELLED"), null);
    assert.equal(resolveOrderTransition("CANCELLED", "CONFIRMED"), null);
    assert.equal(resolveOrderTransition("PLACED", "NOPE"), null);
  });
});

describe("order number", () => {
  it("has the SHP-YYYYMMDD-XXXXXX shape", () => {
    const number = generateOrderNumber(new Date("2026-04-02T00:00:00Z").getTime());
    assert.match(number, /^SHP-20260402-[A-Z0-9]{4,8}$/);
  });
});

describe("buildAdminOrderQuery", () => {
  it("defaults to no filters", () => {
    assert.deepEqual(buildAdminOrderQuery({}), { where: {} });
  });

  it("filters by status and search text", () => {
    const parsed = buildAdminOrderQuery({ status: "shipped", q: "asha" });
    assert.equal(parsed.where.status, "SHIPPED");
    assert.ok(Array.isArray(parsed.where.OR));
    assert.ok(
      parsed.where.OR.some((clause) => clause.customerName?.contains === "asha"),
    );
  });

  it("rejects an unknown status", () => {
    assert.match(buildAdminOrderQuery({ status: "junk" }).error, /status/i);
  });

  it("treats status=all as no filter", () => {
    assert.equal(buildAdminOrderQuery({ status: "all" }).where.status, undefined);
  });
});

describe("serialiseOrder", () => {
  it("shapes a joined address and item snapshots", () => {
    const result = serialiseOrder(orderRow());
    assert.equal(result.address, "12 Market Road, Pune, MH 411001");
    assert.equal(result.customer.name, "Asha Rao");
    assert.equal(result.items[0].productId, "product-1");
    assert.equal(result.payment, "cod");
    assert.equal(result.events[0].status, "PLACED");
  });
});

describe("order invoice", () => {
  let restore = () => {};

  afterEach(() => {
    restore();
    restore = () => {};
  });

  it("returns a PDF for the order owner", async () => {
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow(),
      },
    });

    const res = await fetch(`${baseUrl}/api/orders/order-1/invoice`, {
      headers: { Authorization: `Bearer ${tokenFor("user-1")}` },
    });

    const failureBody = res.status === 200 ? null : await res.json();
    assert.equal(res.status, 200, failureBody ? JSON.stringify(failureBody) : undefined);
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.match(res.headers.get("content-disposition") || "", /\.pdf/);
    const bytes = await res.arrayBuffer();
    assert.ok(bytes.byteLength > 100);
    assert.equal(Buffer.from(bytes).subarray(0, 4).toString(), "%PDF");
  });

  it("rejects a customer who does not own the order", async () => {
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow(),
      },
    });

    const res = await fetch(`${baseUrl}/api/orders/order-1/invoice`, {
      headers: { Authorization: `Bearer ${tokenFor("user-2")}` },
    });

    assert.equal(res.status, 403);
  });
});

describe("ensureOrderFromPayment", () => {
  let restore = () => {};

  afterEach(() => {
    restore();
    restore = () => {};
  });

  it("creates one order with item snapshots and a starter event", async () => {
    let created = null;
    restore = patchPrisma({
      order: {
        findUnique: async () => null,
        create: async ({ data }) => {
          created = data;
          return orderRow({ ...data, items: data.items.create });
        },
      },
    });

    const order = await ensureOrderFromPayment({
      orderId: "ORD-1",
      userId: "user-1",
      email: "asha@example.com",
      name: "Asha Rao",
      phone: "9876543210",
      address: "12 Market Road",
      city: "Pune",
      state: "MH",
      zip: "411001",
      subtotal: 800,
      discount: 0,
      shipping: 79,
      amount: 879,
      method: "cod",
      status: "PENDING",
      provider: "cod",
      items: [
        {
          id: "product-1",
          name: "Linen Shirt",
          image: "x",
          price: 800,
          originalPrice: 1000,
          qty: 1,
          lineTotal: 800,
        },
      ],
    });

    assert.ok(order);
    assert.equal(created.checkoutId, "ORD-1");
    assert.equal(created.total, 879);
    assert.equal(created.items.create[0].productId, "product-1");
    assert.equal(created.events.create.status, "PLACED");
  });

  it("returns the existing order instead of duplicating", async () => {
    let createCalled = false;
    restore = patchPrisma({
      order: {
        findUnique: async () => orderRow(),
        create: async () => {
          createCalled = true;
          return orderRow();
        },
      },
    });

    const order = await ensureOrderFromPayment({
      orderId: "ORD-1",
      items: [{ id: "p", name: "x", price: 1, qty: 1 }],
    });

    assert.equal(order.id, "order-1");
    assert.equal(createCalled, false);
  });

  it("returns the winner on a checkout race (P2002)", async () => {
    let lookups = 0;
    restore = patchPrisma({
      order: {
        findUnique: async () => {
          lookups += 1;
          return lookups === 1 ? null : orderRow({ id: "winner" });
        },
        create: async () => {
          const error = new Error("Unique constraint failed");
          error.code = "P2002";
          throw error;
        },
      },
    });

    const order = await ensureOrderFromPayment({
      orderId: "ORD-1",
      items: [{ id: "p", name: "x", price: 1, qty: 1 }],
    });

    assert.equal(order.id, "winner");
  });
});

describe("order API authorization", () => {
  it("rejects customers without a token", async () => {
    for (const [path, method] of [
      ["/api/orders", "GET"],
      ["/api/orders/order-1", "GET"],
      ["/api/admin/orders", "GET"],
    ]) {
      const res = await json(path, { method });
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  });

  it("rejects a customer from the admin order list", async () => {
    const res = await json("/api/admin/orders", { token: tokenFor() });
    assert.equal(res.status, 403);
  });
});

describe("customer order API", () => {
  let restore = () => {};

  afterEach(() => {
    restore();
    restore = () => {};
  });

  it("lists only the signed-in customer's orders", async () => {
    let findArgs = null;
    restore = patchPrisma({
      order: {
        findMany: async (args) => {
          findArgs = args;
          return [orderRow()];
        },
        count: async () => 1,
      },
    });

    const res = await json("/api/orders", { token: tokenFor("user-9") });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.pagination.total, 1);
    assert.deepEqual(findArgs.where, { userId: "user-9" });
    assert.equal(res.body.data[0].orderNumber, "SHP-20260402-ABC123");
  });

  it("returns 404 for an order that is not theirs", async () => {
    restore = patchPrisma({
      order: { findFirst: async () => null },
    });
    const res = await json("/api/orders/order-1", { token: tokenFor("user-9") });
    assert.equal(res.status, 404);
  });

  it("tracks a guest order by number and email", async () => {
    let where = null;
    restore = patchPrisma({
      order: {
        findFirst: async (args) => {
          where = args.where;
          return orderRow({ userId: null });
        },
      },
    });

    const res = await json(
      "/api/orders/track?orderNumber=SHP-20260402-ABC123&email=asha@example.com",
    );

    assert.equal(res.status, 200);
    assert.deepEqual(where, {
      orderNumber: "SHP-20260402-ABC123",
      email: "asha@example.com",
    });
  });

  it("requires both number and email to track", async () => {
    const res = await json("/api/orders/track?orderNumber=SHP-1");
    assert.equal(res.status, 400);
  });
});

describe("admin order API", () => {
  let restore = () => {};

  afterEach(() => {
    restore();
    restore = () => {};
  });

  const adminToken = () => tokenFor("admin-1", "ADMIN");

  it("lists with search, status filter and pagination", async () => {
    let findArgs = null;
    restore = patchPrisma({
      order: {
        findMany: async (args) => {
          findArgs = args;
          return [orderRow()];
        },
        count: async () => 1,
      },
    });

    const res = await json(
      "/api/admin/orders?status=PLACED&q=asha&page=2&limit=5",
      { token: adminToken() },
    );

    assert.equal(res.status, 200);
    assert.equal(findArgs.where.status, "PLACED");
    assert.equal(findArgs.skip, 5);
    assert.equal(findArgs.take, 5);
    assert.equal(res.body.pagination.page, 2);
  });

  it("returns 400 for an invalid status filter", async () => {
    restore = patchPrisma({ order: {} });
    const res = await json("/api/admin/orders?status=junk", {
      token: adminToken(),
    });
    assert.equal(res.status, 400);
  });

  it("moves an order forward and appends a timeline event", async () => {
    let updateData = null;
    restore = patchPrisma({
      order: {
        findUnique: async () => ({ id: "order-1", status: "PLACED" }),
        update: async ({ data }) => {
          updateData = data;
          return orderRow({ status: data.status, events: [] });
        },
      },
    });

    const res = await json("/api/admin/orders/order-1/status", {
      method: "PUT",
      body: { status: "CONFIRMED" },
      token: adminToken(),
    });

    assert.equal(res.status, 200);
    assert.equal(updateData.status, "CONFIRMED");
    assert.equal(updateData.events.create.status, "CONFIRMED");
    assert.equal(updateData.events.create.actor, "ADMIN");
  });

  it("refuses an invalid transition", async () => {
    restore = patchPrisma({
      order: {
        findUnique: async () => ({ id: "order-1", status: "DELIVERED" }),
        update: async () => ({ id: "order-1", status: "CONFIRMED" }),
      },
    });

    const res = await json("/api/admin/orders/order-1/status", {
      method: "PUT",
      body: { status: "CONFIRMED" },
      token: adminToken(),
    });

    assert.equal(res.status, 409);
  });

  it("refuses an unknown status value", async () => {
    restore = patchPrisma({ order: {} });
    const res = await json("/api/admin/orders/order-1/status", {
      method: "PUT",
      body: { status: "TELEPORTED" },
      token: adminToken(),
    });
    assert.equal(res.status, 400);
  });

  it("returns 404 when updating a missing order", async () => {
    restore = patchPrisma({
      order: { findUnique: async () => null },
    });
    const res = await json("/api/admin/orders/nope/status", {
      method: "PUT",
      body: { status: "CONFIRMED" },
      token: adminToken(),
    });
    assert.equal(res.status, 404);
  });
});

describe("updateOrderStatus unit", () => {
  it("exports the handler", () => {
    assert.equal(typeof updateOrderStatus, "function");
  });
});
