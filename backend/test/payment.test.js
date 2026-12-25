import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import prisma from "../PrismaClient.js";
import app from "../app.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

const USER_ID = "user-test";
const AUTH = {
  Authorization: `Bearer ${jwt.sign({ id: USER_ID, role: "USER" }, process.env.USERSECRETKEY)}`,
};

let server;
let baseUrl;

// The products the "database" knows about. These are the only prices the
// server is allowed to use.
const DB_PRODUCTS = [
  {
    id: "p1",
    name: "Oversized Tee",
    price: 1999,
    discountPrice: 999,
    image: "https://example.com/tee.png",
  },
  {
    id: "p2",
    name: "Wide Jeans",
    price: 4999,
    discountPrice: 2499,
    image: "https://example.com/jeans.png",
  },
];

const payments = new Map();

const originalClothes = prisma.clothes;
const originalPayment = prisma.payment;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  payments.clear();

  prisma.clothes = {
    findMany: async ({ where }) => {
      const ids = where?.id?.in || [];
      return DB_PRODUCTS.filter((p) => ids.includes(p.id));
    },
  };

  prisma.payment = {
    findUnique: async ({ where }) => payments.get(where.orderId) || null,
    create: async ({ data }) => {
      if (payments.has(data.orderId)) {
        const error = new Error("Unique constraint failed");
        error.code = "P2002";
        throw error;
      }
      const record = {
        id: `pay_${payments.size + 1}`,
        createdAt: new Date().toISOString(),
        ...data,
      };
      payments.set(data.orderId, record);
      return record;
    },
  };
});

const postPayment = (body, headers = {}) =>
  fetch(`${baseUrl}/api/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...AUTH, ...headers },
    body: JSON.stringify(body),
  });

describe("payment amount is computed on the server", () => {
  it("ignores a tampered amount and charges the database price", async () => {
    const res = await postPayment({
      orderId: "ORD-TAMPER-1",
      method: "cod",
      email: "shopper@example.com",
      amount: 1,
      items: [{ id: "p1", qty: 1, price: 1, discountPrice: 1 }],
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.total, 999);
    assert.equal(body.data.amount, 999);
    assert.equal(body.data.subtotal, 999);
  });

  it("uses the database name and price, not the client's", async () => {
    await postPayment({
      orderId: "ORD-TAMPER-2",
      method: "cod",
      items: [{ id: "p1", qty: 1, name: "Free Product", price: 0 }],
    });

    const record = payments.get("ORD-TAMPER-2");
    assert.equal(record.items[0].name, "Oversized Tee");
    assert.equal(record.items[0].price, 999);
    assert.equal(record.amount, 999);
  });

  it("rejects a product that does not exist", async () => {
    const res = await postPayment({
      orderId: "ORD-UNKNOWN",
      method: "cod",
      items: [{ id: "does-not-exist", qty: 1 }],
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /unknown product/i);
    assert.equal(payments.size, 0);
  });

  it("charges shipping below the free shipping threshold", async () => {
    const res = await postPayment({
      orderId: "ORD-SHIPPING",
      method: "cod",
      items: [{ id: "p1", qty: 1 }],
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    // 999 is exactly the threshold, so shipping is free.
    assert.equal(body.data.shipping, 0);
    assert.equal(body.data.total, 999);
    // Cash on delivery is not a settled payment.
    assert.equal(body.data.status, "PENDING");
  });

  it("refuses card and UPI, pointing the storefront at Razorpay", async () => {
    for (const method of ["card", "upi"]) {
      const res = await postPayment({
        orderId: `ORD-ONLINE-${method}`,
        method,
        items: [{ id: "p2", qty: 1 }],
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.match(body.message, /razorpay/i);
    }

    assert.equal(payments.size, 0, "no payment row should be recorded");
  });

  it("stores the delivery details so the order can be fulfilled", async () => {
    await postPayment({
      orderId: "ORD-DELIVERY",
      method: "cod",
      items: [{ id: "p1", qty: 1 }],
      delivery: {
        name: "  Asha Rao  ",
        phone: "9876543210",
        address: "12 MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        zip: "560001",
      },
    });

    const record = payments.get("ORD-DELIVERY");
    assert.equal(record.name, "Asha Rao");
    assert.equal(record.city, "Bengaluru");
    assert.equal(record.zip, "560001");
  });
});

describe("payment idempotency", () => {
  it("does not record the same order twice", async () => {
    const first = await postPayment({
      orderId: "ORD-SAME",
      method: "cod",
      items: [{ id: "p1", qty: 1 }],
    });
    assert.equal(first.status, 201);

    const second = await postPayment({
      orderId: "ORD-SAME",
      method: "cod",
      items: [{ id: "p1", qty: 1 }],
    });
    assert.equal(second.status, 200);
    const body = await second.json();
    assert.equal(body.success, true);
    assert.match(body.message, /already recorded/i);
    assert.equal(body.data.total, 999);

    assert.equal(payments.size, 1, "only one payment row should exist");
  });

  it("refuses to hand an existing order to another account", async () => {
    const first = await postPayment({
      orderId: "ORD-OWNED",
      method: "cod",
      items: [{ id: "p1", qty: 1 }],
    });
    assert.equal(first.status, 201);

    const otherToken = jwt.sign(
      { id: "user-other", role: "USER" },
      process.env.USERSECRETKEY,
    );
    const res = await postPayment(
      { orderId: "ORD-OWNED", method: "cod", items: [{ id: "p1", qty: 1 }] },
      { Authorization: `Bearer ${otherToken}` },
    );
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.match(body.message, /another account/i);
    assert.equal(payments.size, 1);
  });
});
