/**
 * Integration tests that run against the REAL configured database.
 *
 * These are skipped automatically when no DATABASE_URL is configured, so the
 * suite still runs in an environment without a database. Every record created
 * here is deleted again in the `after` hook.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import prisma from "../PrismaClient.js";
import app from "../app.js";
import { __setRazorpayClient, __resetRazorpayClient } from "../src/lib/razorpay.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

const hasDatabase = Boolean(process.env.DATABASE_URL);

let server;
let baseUrl;

// A unique prefix so parallel runs never collide and cleanup is unambiguous.
const RUN_ID = `test-${Date.now()}`;
const testEmails = [`${RUN_ID}-user@example.com`, `${RUN_ID}-news@example.com`];
const createdProductIds = [];
const createdOrderIds = [];

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  // Clean up everything this file created.
  await prisma.payment.deleteMany({
    where: { orderId: { in: createdOrderIds } },
  });
  await prisma.newsletterSubscriber.deleteMany({
    where: { email: { in: testEmails } },
  });
  await prisma.user.deleteMany({ where: { email: { in: testEmails } } });
  if (createdProductIds.length) {
    await prisma.clothes.deleteMany({ where: { id: { in: createdProductIds } } });
  }
  await new Promise((resolve) => server.close(resolve));
  __resetRazorpayClient();
  await prisma.$disconnect();
});

const post = (path, body, headers = {}) =>
  fetch(`${baseUrl}/api${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${jwt.sign({ id: `${RUN_ID}-buyer`, role: "USER" }, process.env.USERSECRETKEY)}`,
      ...headers,
    },
    body: JSON.stringify(body),
  });

describe("live database: product creation and pricing", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  it("stores a product and reads it back", async () => {
    const product = await prisma.clothes.create({
      data: {
        name: `${RUN_ID} Tee`,
        price: 2000,
        discountPrice: 1000,
        description: "Temporary product created by the integration test.",
        image: "https://example.com/test.png",
        category: "MEN",
      },
    });
    createdProductIds.push(product.id);

    const res = await fetch(`${baseUrl}/api/clothes/${product.id}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.name, `${RUN_ID} Tee`);
    assert.equal(body.data.discountPrice, 1000);
  });

  it("rejects an invalid category", async () => {
    const res = await fetch(`${baseUrl}/api/clothes?category=UNISEX`);
    assert.equal(res.status, 400);
  });
});

describe("live database: payment security", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  let product;

  before(async () => {
    product = await prisma.clothes.create({
      data: {
        name: `${RUN_ID} Payment Tee`,
        price: 2000,
        discountPrice: 1000,
        description: "Temporary product created by the integration test.",
        image: "https://example.com/test.png",
        category: "MEN",
      },
    });
    createdProductIds.push(product.id);
  });

  it("charges the database price, ignoring a tampered amount", async () => {
    const orderId = `${RUN_ID}-tamper`;
    createdOrderIds.push(orderId);

    const res = await post("/payments", {
      orderId,
      method: "cod",
      email: testEmails[0],
      amount: 1,
      items: [{ id: product.id, qty: 1, price: 1, discountPrice: 1 }],
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.total, 1000);
    assert.equal(body.data.amount, 1000);
    assert.equal(body.data.items[0].name, `${RUN_ID} Payment Tee`);

    // Confirm the same values are in the database.
    const row = await prisma.payment.findUnique({ where: { orderId } });
    assert.equal(row.amount, 1000);
    assert.equal(row.subtotal, 1000);
  });

  it("refuses online methods, which must go through Razorpay", async () => {
    const orderId = `${RUN_ID}-online`;
    createdOrderIds.push(orderId);

    const res = await post("/payments", {
      orderId,
      method: "upi",
      email: testEmails[0],
      items: [{ id: product.id, qty: 1 }],
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /razorpay/i);

    const row = await prisma.payment.findUnique({ where: { orderId } });
    assert.equal(row, null, "no payment row should be recorded");
  });

  it("does not record the same order twice", async () => {
    const orderId = `${RUN_ID}-idem`;
    createdOrderIds.push(orderId);

    const payload = {
      orderId,
      method: "cod",
      email: testEmails[0],
      items: [{ id: product.id, qty: 2 }],
    };

    const first = await post("/payments", payload);
    assert.equal(first.status, 201);

    const second = await post("/payments", payload);
    assert.equal(second.status, 200);
    const body = await second.json();
    assert.match(body.message, /already recorded/i);
    assert.equal(body.data.total, 2000);

    const count = await prisma.payment.count({ where: { orderId } });
    assert.equal(count, 1, "exactly one payment row should exist");
  });

  it("stores the delivery details", async () => {
    const orderId = `${RUN_ID}-delivery`;
    createdOrderIds.push(orderId);

    await post("/payments", {
      orderId,
      method: "cod",
      email: testEmails[0],
      items: [{ id: product.id, qty: 1 }],
      delivery: {
        name: "Test Recipient",
        phone: "9876543210",
        address: "1 Test Street",
        city: "Testville",
        state: "Teststate",
        zip: "123456",
      },
    });

    const row = await prisma.payment.findUnique({ where: { orderId } });
    assert.equal(row.name, "Test Recipient");
    assert.equal(row.city, "Testville");
    assert.equal(row.zip, "123456");
    // Cash on delivery is not a settled payment.
    assert.equal(row.status, "PENDING");
  });
});

describe("live database: razorpay attempts", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  let product;
  let providerOrderCounter = 0;

  before(async () => {
    product = await prisma.clothes.create({
      data: {
        name: `${RUN_ID} Razorpay Tee`,
        price: 2000,
        discountPrice: 1000,
        description: "Temporary product created by the integration test.",
        image: "https://example.com/test.png",
        category: "MEN",
      },
    });
    createdProductIds.push(product.id);

    // The Razorpay SDK is stubbed so the test never reaches the provider.
    __setRazorpayClient({
      orders: {
        create: async ({ amount, currency }) => {
          providerOrderCounter += 1;
          return { id: `order_test_${providerOrderCounter}`, amount, currency };
        },
      },
      payments: {
        fetch: async () => {
          const error = new Error("not found");
          error.statusCode = 404;
          throw error;
        },
      },
    });
  });

  it("stores an attempt for each checkout attempt of one order", async () => {
    const orderId = `${RUN_ID}-attempt`;
    createdOrderIds.push(orderId);

    const first = await post("/payments/razorpay/order", {
      orderId,
      attemptKey: `${RUN_ID}_attempt_1`,
      method: "upi",
      email: testEmails[0],
      items: [{ id: product.id, qty: 1 }],
    });
    assert.equal(first.status, 201);
    const firstBody = await first.json();
    assert.equal(firstBody.data.amount, 100000);

    // Replaying the same attempt key reuses the provider order.
    const replay = await post("/payments/razorpay/order", {
      orderId,
      attemptKey: `${RUN_ID}_attempt_1`,
      method: "upi",
      email: testEmails[0],
      items: [{ id: product.id, qty: 1 }],
    });
    assert.equal(replay.status, 200);
    const replayBody = await replay.json();
    assert.equal(
      replayBody.data.razorpayOrderId,
      firstBody.data.razorpayOrderId,
    );

    // A new attempt key gets a new provider order.
    const second = await post("/payments/razorpay/order", {
      orderId,
      attemptKey: `${RUN_ID}_attempt_2`,
      method: "upi",
      email: testEmails[0],
      items: [{ id: product.id, qty: 1 }],
    });
    assert.equal(second.status, 201);
    const secondBody = await second.json();
    assert.notEqual(
      secondBody.data.razorpayOrderId,
      firstBody.data.razorpayOrderId,
    );

    const payment = await prisma.payment.findUnique({ where: { orderId } });
    assert.equal(payment.status, "CREATED");
    assert.equal(payment.provider, "razorpay");
    assert.equal(payment.amount, 1000);

    const attempts = await prisma.paymentAttempt.findMany({
      where: { paymentId: payment.id },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(attempts.length, 2, "one row per checkout attempt");
    assert.equal(attempts[0].amountPaise, 100000);
    assert.equal(attempts[0].status, "CREATED");
    assert.ok(attempts[0].razorpayOrderId);
    assert.ok(attempts[1].razorpayOrderId);
  });

  it("refuses an online method on the legacy payment endpoint", async () => {
    const orderId = `${RUN_ID}-legacy-online`;
    createdOrderIds.push(orderId);

    const res = await post("/payments", {
      orderId,
      method: "upi",
      email: testEmails[0],
      items: [{ id: product.id, qty: 1 }],
    });

    assert.equal(res.status, 400);
    const row = await prisma.payment.findUnique({ where: { orderId } });
    assert.equal(row, null);
  });
});

describe("live database: authentication", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  it("registers a user and can log them back in", async () => {
    const email = testEmails[0];
    const password = "sup3rsecret";

    const register = await post("/register", {
      name: "Test User",
      email,
      phone: "9876543210",
      address: "1 Test Street",
      password,
    });
    assert.equal(register.status, 201);
    const registered = await register.json();
    assert.equal(registered.user.email, email);
    assert.equal(registered.user.role, "USER");
    assert.ok(registered.token);

    const login = await post("/login", { email, password });
    assert.equal(login.status, 200);
    const loggedIn = await login.json();
    assert.ok(loggedIn.token);
  });

  it("rejects a duplicate email", async () => {
    const email = testEmails[0];
    const res = await post("/register", {
      name: "Test User",
      email,
      phone: "9876543210",
      address: "1 Test Street",
      password: "sup3rsecret",
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /already exists/i);
  });

  it("rejects a wrong password", async () => {
    const res = await post("/login", {
      email: testEmails[0],
      password: "wrongpassword",
    });
    assert.equal(res.status, 401);
  });

  it("logs in regardless of the case of the email address", async () => {
    const email = testEmails[0];
    const password = "sup3rsecret";

    for (const variant of [email.toUpperCase(), email]) {
      const res = await post("/login", { email: variant, password });
      assert.equal(res.status, 200, `login failed for ${variant}`);
      const body = await res.json();
      assert.equal(body.user.email, email);
      assert.ok(body.token);
    }
  });

  it("stores email addresses in lower case", async () => {
    const email = testEmails[0];
    const row = await prisma.user.findUnique({ where: { email } });
    assert.ok(row, "the account should exist");
    assert.equal(row.email, row.email.toLowerCase());
  });

  it("rejects a duplicate email that differs only in case", async () => {
    const res = await post("/register", {
      name: "Test User",
      email: testEmails[0].toUpperCase(),
      phone: "9876543210",
      address: "1 Test Street",
      password: "sup3rsecret",
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /already exists/i);
  });

  it("refuses a non-admin token on admin routes", async () => {
    const login = await post("/login", {
      email: testEmails[0],
      password: "sup3rsecret",
    });
    const { token } = await login.json();

    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 403);
  });

  it("allows an admin token on admin routes", async () => {
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    assert.ok(admin, "the database needs at least one admin account");

    const jwt = (await import("jsonwebtoken")).default;
    const token = jwt.sign({ id: admin.id, role: admin.role }, process.env.USERSECRETKEY, {
      expiresIn: "5m",
    });

    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data));
  });

  it("rejects a tampered token", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.e30.invalid" },
    });
    assert.equal(res.status, 401);
  });
});

describe("live database: newsletter", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  it("subscribes and is idempotent", async () => {
    const email = testEmails[1];

    const first = await post("/newsletter", { email });
    assert.equal(first.status, 201);

    const second = await post("/newsletter", { email });
    assert.equal(second.status, 200);
    const body = await second.json();
    assert.match(body.message, /already on the list/i);

    const count = await prisma.newsletterSubscriber.count({ where: { email } });
    assert.equal(count, 1);
  });

  it("normalises the email address", async () => {
    const email = testEmails[1];
    const res = await post("/newsletter", { email: `  ${email.toUpperCase()}  ` });
    assert.equal(res.status, 200);

    const row = await prisma.newsletterSubscriber.findUnique({ where: { email } });
    assert.ok(row, "the email should be stored in lower case");
  });
});
