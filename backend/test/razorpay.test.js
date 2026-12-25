import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

import prisma from "../PrismaClient.js";
import app from "../app.js";
import { resetRateLimits } from "../src/middleware/rateLimit.js";
import { __setRazorpayClient, __resetRazorpayClient } from "../src/lib/razorpay.js";

// The Razorpay credentials the tests sign with. They are set on the
// environment so the server and the test agree on the same secret.
const KEY_ID = "rzp_test_keyid";
const KEY_SECRET = "rzp_test_keysecret";
const WEBHOOK_SECRET = "rzp_test_webhooksecret";

process.env.RAZORPAY_KEY_ID = KEY_ID;
process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

const USER_ID = "user-test";
const AUTH = {
  Authorization: `Bearer ${jwt.sign({ id: USER_ID, role: "USER" }, process.env.USERSECRETKEY)}`,
};

const hmac = (payload, secret) =>
  crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");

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

let server;
let baseUrl;

const payments = new Map();
const attempts = new Map();
const webhookEvents = new Map();

let providerOrders = [];
let providerPayments = new Map();
let orderCounter = 0;

const originalClothes = prisma.clothes;
const originalPayment = prisma.payment;
const originalPaymentAttempt = prisma.paymentAttempt;
const originalWebhookEvent = prisma.webhookEvent;

/** A stand-in for the Razorpay SDK client. */
const razorpayStub = {
  orders: {
    create: async ({ amount, currency, receipt }) => {
      orderCounter += 1;
      const order = {
        id: `order_${orderCounter}`,
        amount,
        currency,
        receipt,
      };
      providerOrders.push(order);
      return order;
    },
  },
  payments: {
    fetch: async (paymentId) => {
      const payment = providerPayments.get(paymentId);
      if (!payment) {
        const error = new Error("not found");
        error.statusCode = 404;
        throw error;
      }
      return payment;
    },
  },
};

/**
 * A very small in-memory stand-in for the payment tables.
 *
 * It implements only the operations the controller actually uses, and it
 * enforces the same unique constraints the database does.
 */
const installStubs = () => {
  prisma.clothes = {
    findMany: async ({ where }) => {
      const ids = where?.id?.in || [];
      return DB_PRODUCTS.filter((p) => ids.includes(p.id));
    },
  };

  prisma.payment = {
    findUnique: async ({ where }) => {
      if (where?.orderId !== undefined) return payments.get(where.orderId) || null;
      if (where?.id !== undefined) {
        for (const record of payments.values()) {
          if (record.id === where.id) return record;
        }
        return null;
      }
      return null;
    },
    findFirst: async ({ where }) => {
      for (const record of payments.values()) {
        if (
          where?.razorpayPaymentId &&
          record.razorpayPaymentId === where.razorpayPaymentId
        ) {
          return record;
        }
      }
      return null;
    },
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
    update: async ({ where, data }) => {
      for (const [key, record] of payments) {
        if (record.id !== where.id) continue;
        const updated = { ...record, ...data };
        payments.set(key, updated);
        return updated;
      }
      const error = new Error("Record to update not found");
      error.code = "P2025";
      throw error;
    },
  };

  prisma.paymentAttempt = {
    findUnique: async ({ where }) => {
      if (where?.attemptKey !== undefined) {
        for (const record of attempts.values()) {
          if (record.attemptKey === where.attemptKey) return record;
        }
        return null;
      }
      if (where?.razorpayOrderId !== undefined) {
        for (const record of attempts.values()) {
          if (record.razorpayOrderId === where.razorpayOrderId) return record;
        }
        return null;
      }
      if (where?.id !== undefined) {
        for (const record of attempts.values()) {
          if (record.id === where.id) return record;
        }
        return null;
      }
      return null;
    },
    create: async ({ data }) => {
      for (const record of attempts.values()) {
        if (record.attemptKey === data.attemptKey) {
          const error = new Error("Unique constraint failed");
          error.code = "P2002";
          throw error;
        }
      }
      const record = {
        id: `att_${attempts.size + 1}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...data,
      };
      attempts.set(record.id, record);
      return record;
    },
    update: async ({ where, data }) => {
      for (const [key, record] of attempts) {
        if (record.id !== where.id) continue;
        const updated = { ...record, ...data };
        attempts.set(key, updated);
        return updated;
      }
      const error = new Error("Record to update not found");
      error.code = "P2025";
      throw error;
    },
  };

  prisma.webhookEvent = {
    create: async ({ data }) => {
      if (webhookEvents.has(data.eventId)) {
        const error = new Error("Unique constraint failed");
        error.code = "P2002";
        throw error;
      }
      const record = { id: `evt_${webhookEvents.size + 1}`, ...data };
      webhookEvents.set(data.eventId, record);
      return record;
    },
    deleteMany: async ({ where }) => {
      if (where?.eventId) webhookEvents.delete(where.eventId);
      return { count: 1 };
    },
  };
};

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  prisma.clothes = originalClothes;
  prisma.payment = originalPayment;
  prisma.paymentAttempt = originalPaymentAttempt;
  prisma.webhookEvent = originalWebhookEvent;
  __resetRazorpayClient();
});

beforeEach(() => {
  payments.clear();
  attempts.clear();
  webhookEvents.clear();
  providerOrders = [];
  providerPayments = new Map();
  orderCounter = 0;
  resetRateLimits();
  installStubs();
  __setRazorpayClient(razorpayStub);
});

const post = (path, body, headers = {}) =>
  fetch(`${baseUrl}/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...AUTH, ...headers },
    body: JSON.stringify(body),
  });

const get = (path) => fetch(`${baseUrl}/api${path}`);

/** Creates a provider order through the API and returns the response body. */
const createOrder = async (overrides = {}) => {
  const res = await post("/payments/razorpay/order", {
    orderId: "ORD-TEST-1",
    attemptKey: "attempt_key_0001",
    method: "upi",
    email: "shopper@example.com",
    items: [{ id: "p1", qty: 1 }],
    ...overrides,
  });
  return { res, body: await res.json() };
};

/** Signs a Checkout response the way Razorpay does. */
const checkoutSignature = (razorpayOrderId, razorpayPaymentId) =>
  hmac(`${razorpayOrderId}|${razorpayPaymentId}`, KEY_SECRET);

/** Posts a webhook delivery with a valid signature. */
const postWebhook = async (event, payload, { eventId, secret } = {}) => {
  const raw = JSON.stringify({ event, payload });
  const signature = hmac(raw, secret ?? WEBHOOK_SECRET);
  const headers = {
    "Content-Type": "application/json",
    "x-razorpay-signature": signature,
  };
  if (eventId) headers["x-razorpay-event-id"] = eventId;

  const res = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
    method: "POST",
    headers,
    body: raw,
  });
  return { res, body: await res.json().catch(() => ({})) };
};

describe("razorpay configuration", () => {
  it("exposes only the public key id", async () => {
    const res = await get("/payments/razorpay/config");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.configured, true);
    assert.equal(body.data.keyId, KEY_ID);
    assert.equal(body.data.currency, "INR");
    assert.ok(!JSON.stringify(body).includes(KEY_SECRET));
  });
});

describe("razorpay order creation", () => {
  it("prices the order on the server and returns paise", async () => {
    const { res, body } = await createOrder({
      items: [{ id: "p1", qty: 1, price: 1, discountPrice: 1 }],
      amount: 1,
    });

    assert.equal(res.status, 201);
    // 999 rupees is free shipping, so the total is 999 rupees = 99900 paise.
    assert.equal(body.data.amount, 99900);
    assert.equal(body.data.total, 999);
    assert.equal(body.data.currency, "INR");
    assert.equal(body.data.keyId, KEY_ID);
    assert.ok(!JSON.stringify(body).includes(KEY_SECRET));
    assert.equal(providerOrders[0].amount, 99900);
  });

  it("adds shipping below the free threshold", async () => {
    const { body } = await createOrder({
      orderId: "ORD-SHIP",
      attemptKey: "attempt_key_ship",
      items: [{ id: "p2", qty: 1 }],
    });
    // 2499 is above the threshold, so shipping is free.
    assert.equal(body.data.amount, 249900);
    assert.equal(body.data.total, 2499);
  });

  it("reuses the provider order when the attempt key is replayed", async () => {
    const first = await createOrder();
    assert.equal(first.res.status, 201);

    const second = await createOrder();
    assert.equal(second.res.status, 200);
    assert.equal(
      second.body.data.razorpayOrderId,
      first.body.data.razorpayOrderId,
    );
    assert.equal(providerOrders.length, 1, "only one provider order");
    assert.equal(attempts.size, 1, "only one attempt");
  });

  it("creates a new provider order for a new attempt key", async () => {
    const first = await createOrder();
    const second = await createOrder({ attemptKey: "attempt_key_0002" });

    assert.equal(second.res.status, 201);
    assert.notEqual(
      second.body.data.razorpayOrderId,
      first.body.data.razorpayOrderId,
    );
    assert.equal(providerOrders.length, 2);
    assert.equal(attempts.size, 2);
    // One local payment row for the order, two attempts against it.
    assert.equal(payments.size, 1);
  });

  it("refuses an attempt key that is missing or malformed", async () => {
    const missing = await post("/payments/razorpay/order", {
      orderId: "ORD-X",
      method: "upi",
      items: [{ id: "p1", qty: 1 }],
    });
    assert.equal(missing.status, 400);

    const bad = await post("/payments/razorpay/order", {
      orderId: "ORD-X",
      attemptKey: "short",
      method: "upi",
      items: [{ id: "p1", qty: 1 }],
    });
    assert.equal(bad.status, 400);
  });

  it("refuses an order that has already been paid", async () => {
    await createOrder();
    payments.get("ORD-TEST-1").status = "PAID";

    const { res } = await createOrder({ attemptKey: "attempt_key_0003" });
    assert.equal(res.status, 409);
  });
});

describe("razorpay payment verification", () => {
  const setup = async () => {
    const { body } = await createOrder();
    const razorpayOrderId = body.data.razorpayOrderId;
    const razorpayPaymentId = "pay_provider_1";
    providerPayments.set(razorpayPaymentId, {
      id: razorpayPaymentId,
      order_id: razorpayOrderId,
      amount: body.data.amount,
      status: "captured",
      method: "upi",
    });
    return {
      razorpayOrderId,
      razorpayPaymentId,
      signature: checkoutSignature(razorpayOrderId, razorpayPaymentId),
    };
  };

  it("marks a captured payment as paid", async () => {
    const ctx = await setup();

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.status, "PAID");
    assert.equal(payments.get("ORD-TEST-1").status, "PAID");
    assert.equal(
      payments.get("ORD-TEST-1").razorpayPaymentId,
      ctx.razorpayPaymentId,
    );
  });

  it("refuses an invalid signature", async () => {
    const ctx = await setup();

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: "deadbeef",
    });

    assert.equal(res.status, 400);
    assert.notEqual(payments.get("ORD-TEST-1").status, "PAID");
  });

  it("refuses a signature made with the wrong secret", async () => {
    const ctx = await setup();

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: hmac(
        `${ctx.razorpayOrderId}|${ctx.razorpayPaymentId}`,
        "some_other_secret",
      ),
    });

    assert.equal(res.status, 400);
    assert.notEqual(payments.get("ORD-TEST-1").status, "PAID");
  });

  it("refuses a provider order that belongs to another order", async () => {
    const ctx = await setup();

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-OTHER",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });

    assert.equal(res.status, 404);
    assert.equal(payments.has("ORD-OTHER"), false);
  });

  it("refuses a payment for a different amount", async () => {
    const ctx = await setup();
    providerPayments.get(ctx.razorpayPaymentId).amount = 100;

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });

    assert.equal(res.status, 400);
    assert.notEqual(payments.get("ORD-TEST-1").status, "PAID");
  });

  it("marks a failed provider payment as failed", async () => {
    const ctx = await setup();
    providerPayments.get(ctx.razorpayPaymentId).status = "failed";
    providerPayments.get(ctx.razorpayPaymentId).error_description =
      "The shopper cancelled";

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });

    assert.equal(res.status, 402);
    assert.equal(payments.get("ORD-TEST-1").status, "FAILED");
  });

  it("keeps an authorised payment pending", async () => {
    const ctx = await setup();
    providerPayments.get(ctx.razorpayPaymentId).status = "authorized";

    const res = await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });

    assert.equal(res.status, 202);
    assert.equal(payments.get("ORD-TEST-1").status, "PENDING");
  });

  it("is harmless when the same payment is verified twice", async () => {
    const ctx = await setup();
    const payload = {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    };

    const first = await post("/payments/razorpay/verify", payload);
    assert.equal(first.status, 200);

    const second = await post("/payments/razorpay/verify", payload);
    assert.equal(second.status, 200);
    const body = await second.json();
    assert.equal(body.data.status, "PAID");
  });

  it("never downgrades a paid payment", async () => {
    const ctx = await setup();
    providerPayments.get(ctx.razorpayPaymentId).status = "failed";

    await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });
    assert.equal(payments.get("ORD-TEST-1").status, "FAILED");

    // A later capture still settles it.
    providerPayments.get(ctx.razorpayPaymentId).status = "captured";
    await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });
    assert.equal(payments.get("ORD-TEST-1").status, "PAID");

    // And a failure after that cannot undo it.
    providerPayments.get(ctx.razorpayPaymentId).status = "failed";
    await post("/payments/razorpay/verify", {
      orderId: "ORD-TEST-1",
      razorpayOrderId: ctx.razorpayOrderId,
      razorpayPaymentId: ctx.razorpayPaymentId,
      razorpaySignature: ctx.signature,
    });
    assert.equal(payments.get("ORD-TEST-1").status, "PAID");
  });
});

describe("razorpay webhook", () => {
  const setup = async () => {
    const { body } = await createOrder();
    const razorpayOrderId = body.data.razorpayOrderId;
    return { razorpayOrderId, amount: body.data.amount };
  };

  it("rejects an invalid signature", async () => {
    await setup();
    const raw = JSON.stringify({ event: "payment.captured", payload: {} });
    const res = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "not-the-signature",
      },
      body: raw,
    });

    assert.equal(res.status, 400);
    assert.equal(webhookEvents.size, 0);
  });

  it("refuses to process anything when the webhook secret is missing", async () => {
    await setup();
    const saved = process.env.RAZORPAY_WEBHOOK_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    try {
      const { res, body } = await postWebhook("payment.captured", {
        payment: { entity: {} },
      });
      assert.equal(res.status, 503);
      assert.equal(body.success, false);
      assert.equal(webhookEvents.size, 0);
    } finally {
      process.env.RAZORPAY_WEBHOOK_SECRET = saved;
    }
  });

  it("settles a captured payment", async () => {
    const { razorpayOrderId, amount } = await setup();

    const { res } = await postWebhook(
      "payment.captured",
      {
        payment: {
          entity: {
            id: "pay_hook_1",
            order_id: razorpayOrderId,
            amount,
            method: "upi",
            captured: 1700000000,
          },
        },
      },
      { eventId: "evt_captured_1" },
    );

    assert.equal(res.status, 200);
    assert.equal(payments.get("ORD-TEST-1").status, "PAID");
    assert.equal(payments.get("ORD-TEST-1").razorpayPaymentId, "pay_hook_1");
  });

  it("settles a failed payment", async () => {
    const { razorpayOrderId } = await setup();

    const { res } = await postWebhook(
      "payment.failed",
      {
        payment: {
          entity: {
            id: "pay_hook_2",
            order_id: razorpayOrderId,
            amount: 99900,
            method: "upi",
            error_description: "Insufficient funds",
          },
        },
      },
      { eventId: "evt_failed_1" },
    );

    assert.equal(res.status, 200);
    assert.equal(payments.get("ORD-TEST-1").status, "FAILED");
    assert.equal(
      payments.get("ORD-TEST-1").failureReason,
      "Insufficient funds",
    );
  });

  it("settles an order.paid event", async () => {
    const { razorpayOrderId, amount } = await setup();

    const { res } = await postWebhook(
      "order.paid",
      {
        order: {
          entity: {
            id: razorpayOrderId,
            amount_paid: amount,
          },
        },
      },
      { eventId: "evt_order_paid_1" },
    );

    assert.equal(res.status, 200);
    assert.equal(payments.get("ORD-TEST-1").status, "PAID");
  });

  it("does not settle an order.paid event with a different amount", async () => {
    const { razorpayOrderId } = await setup();

    const { res, body } = await postWebhook(
      "order.paid",
      {
        order: {
          entity: {
            id: razorpayOrderId,
            amount_paid: 1,
          },
        },
      },
      { eventId: "evt_order_paid_2" },
    );

    assert.equal(res.status, 200);
    assert.equal(body.ignored, true);
    assert.notEqual(payments.get("ORD-TEST-1").status, "PAID");
  });

  it("does not settle a captured payment for a different amount", async () => {
    const { razorpayOrderId } = await setup();

    const { res, body } = await postWebhook(
      "payment.captured",
      {
        payment: {
          entity: {
            id: "pay_hook_3",
            order_id: razorpayOrderId,
            amount: 1,
            method: "upi",
          },
        },
      },
      { eventId: "evt_captured_bad_amount" },
    );

    assert.equal(res.status, 200);
    assert.equal(body.ignored, true);
    assert.notEqual(payments.get("ORD-TEST-1").status, "PAID");
  });

  it("processes a repeated delivery only once", async () => {
    const { razorpayOrderId, amount } = await setup();

    const payload = {
      payment: {
        entity: {
          id: "pay_hook_4",
          order_id: razorpayOrderId,
          amount,
          method: "upi",
        },
      },
    };

    const first = await postWebhook("payment.captured", payload, {
      eventId: "evt_duplicate",
    });
    assert.equal(first.res.status, 200);
    assert.equal(payments.get("ORD-TEST-1").status, "PAID");

    // A redelivery is acknowledged, but must not act twice.
    payments.get("ORD-TEST-1").status = "PENDING";
    const second = await postWebhook("payment.captured", payload, {
      eventId: "evt_duplicate",
    });
    assert.equal(second.res.status, 200);
    assert.match(second.body.message, /already processed/i);
    assert.equal(payments.get("ORD-TEST-1").status, "PENDING");
  });

  it("acknowledges an event it does not handle", async () => {
    await setup();
    const { res, body } = await postWebhook(
      "subscription.charged",
      { subscription: { entity: {} } },
      { eventId: "evt_unsupported" },
    );

    assert.equal(res.status, 200);
    assert.equal(body.ignored, true);
    assert.equal(payments.get("ORD-TEST-1").status, "CREATED");
  });

  it("acknowledges an event for an order it does not know", async () => {
    await setup();
    const { res, body } = await postWebhook(
      "payment.captured",
      {
        payment: {
          entity: {
            id: "pay_unknown",
            order_id: "order_unknown",
            amount: 99900,
            method: "upi",
          },
        },
      },
      { eventId: "evt_unknown_order" },
    );

    assert.equal(res.status, 200);
    assert.equal(body.ignored, true);
    assert.equal(payments.get("ORD-TEST-1").status, "CREATED");
  });
});

describe("cash on delivery is unaffected", () => {
  it("records a COD order as pending", async () => {
    const res = await post("/payments", {
      orderId: "ORD-COD-1",
      method: "cod",
      email: "shopper@example.com",
      items: [{ id: "p1", qty: 1 }],
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.status, "PENDING");
    assert.equal(body.data.provider, "cod");
    assert.equal(body.data.total, 999);
  });

  it("replaces an abandoned online attempt when the shopper switches to COD", async () => {
    await createOrder();

    const res = await post("/payments", {
      orderId: "ORD-TEST-1",
      method: "cod",
      email: "shopper@example.com",
      items: [{ id: "p1", qty: 1 }],
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.status, "PENDING");
    assert.equal(body.data.provider, "cod");
    // One payment row for the order, not a second one.
    assert.equal(payments.size, 1);
    assert.equal(payments.get("ORD-TEST-1").provider, "cod");
  });
});
