import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import prisma from "../PrismaClient.js";
import {
  __resetEmailTransport,
  __setEmailTransport,
  enqueueEmail,
  getAdminEmailSettings,
  getEmailPreference,
  marketingEnabled,
  orderUpdatesEnabled,
  processEmailQueue,
  updateAdminEmailSettings,
  updateEmailPreference,
} from "../src/lib/email/service.js";
import {
  adminNewCustomerTemplate,
  adminNewOrderTemplate,
  adminNewReviewTemplate,
  adminPaymentFailedTemplate,
  orderConfirmationTemplate,
  orderStatusTemplate,
  passwordResetTemplate,
  paymentFailedTemplate,
  paymentSuccessTemplate,
  welcomeTemplate,
} from "../src/lib/email/templates.js";
import {
  createUnsubscribeToken,
  generateResetToken,
  hashResetToken,
  verifyUnsubscribeToken,
} from "../src/lib/email/tokens.js";
import {
  queueAdminNewCustomer,
  queueAdminNewOrder,
  queueAdminNewReview,
  queueAdminPaymentFailed,
  queueOrderConfirmation,
  queueOrderStatusUpdate,
  queuePaymentFailed,
  queuePaymentSuccess,
  queueWelcomeEmail,
} from "../src/lib/email/events.js";
import { forgotPassword, resetPassword } from "../src/controller/user/passwordController.js";

process.env.NODE_ENV = "test";
process.env.EMAIL_FORCE = "1";
process.env.EMAIL_UNSUBSCRIBE_SECRET = "test-email-secret";
process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";
process.env.FRONTEND_URL = "https://shopper.test";
process.env.EMAIL_MAX_ATTEMPTS = "3";
process.env.EMAIL_RETRY_BASE_MS = "1000";

const original = {};
const MODELS = [
  "emailLog",
  "emailPreference",
  "appSetting",
  "user",
  "passwordResetToken",
];

const patchPrisma = (patch) => {
  for (const [model, value] of Object.entries(patch)) {
    if (!(model in original)) original[model] = prisma[model];
    prisma[model] = value;
  }
};
const restorePrisma = () => {
  for (const [model, value] of Object.entries(original)) prisma[model] = value;
  for (const key of Object.keys(original)) delete original[key];
};

/** In-memory stand-in for the durable email outbox. */
const makeEmailLog = () => {
  const rows = new Map();
  let counter = 0;

  const byDedupe = (key) =>
    [...rows.values()].find((row) => row.dedupeKey && row.dedupeKey === key) || null;

  const applyUpdate = (row, data) => {
    const next = { ...row };
    for (const [key, value] of Object.entries(data)) {
      if (value && typeof value === "object" && "increment" in value) {
        next[key] = (Number(next[key]) || 0) + Number(value.increment);
      } else {
        next[key] = value;
      }
    }
    return next;
  };

  return {
    rows,
    client: {
      create: async ({ data }) => {
        if (data.dedupeKey && byDedupe(data.dedupeKey)) {
          const error = new Error("Unique constraint failed");
          error.code = "P2002";
          throw error;
        }
        counter += 1;
        const row = {
          id: `em-${counter}`,
          status: "QUEUED",
          attempts: 0,
          maxAttempts: 3,
          scheduledAt: new Date(),
          createdAt: new Date(),
          ...data,
        };
        rows.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }) => {
        if (where.dedupeKey) return byDedupe(where.dedupeKey);
        return rows.get(where.id) || null;
      },
      findMany: async ({ where = {}, take = 50 } = {}) => {
        const now = where.scheduledAt?.lte || new Date();
        return [...rows.values()]
          .filter(
            (row) =>
              (!where.status || row.status === where.status) &&
              (!row.scheduledAt || new Date(row.scheduledAt) <= now),
          )
          .slice(0, take);
      },
      updateMany: async ({ where, data }) => {
        const row = rows.get(where.id);
        if (!row || (where.status && row.status !== where.status)) {
          return { count: 0 };
        }
        rows.set(row.id, applyUpdate(row, data));
        return { count: 1 };
      },
      update: async ({ where, data }) => {
        const row = rows.get(where.id);
        if (!row) {
          const error = new Error("Record not found");
          error.code = "P2025";
          throw error;
        }
        const next = applyUpdate(row, data);
        rows.set(row.id, next);
        return next;
      },
      count: async () => rows.size,
    },
  };
};

const makeAppSetting = (value = {}) => {
  const store = new Map();
  if (value) store.set("email.admin", { key: "email.admin", value });
  return {
    client: {
      findUnique: async ({ where }) => store.get(where.key) || null,
      upsert: async ({ where, create, update }) => {
        const next = { key: where.key, value: store.has(where.key) ? update.value : create.value };
        store.set(where.key, next);
        return next;
      },
    },
    store,
  };
};

const fakeRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
  type() {
    return this;
  },
  send(payload) {
    this.body = payload;
    return this;
  },
});

// ---------------------------------------------------------------------------

describe("email templates", () => {
  const order = {
    orderNumber: "SHP-1",
    total: 1999,
    subtotal: 1999,
    discount: 0,
    shipping: 0,
    items: [{ name: "Tee", qty: 2, price: 999.5, lineTotal: 1999 }],
    address: "1 Test St, Bengaluru",
  };

  const cases = [
    ["welcome", welcomeTemplate({ name: "Asha", shopUrl: "https://shopper.test" })],
    ["password reset", passwordResetTemplate({ resetUrl: "https://shopper.test/reset?token=x" })],
    ["order confirmation", orderConfirmationTemplate({ order })],
    ["payment success", paymentSuccessTemplate({ order })],
    ["payment failed", paymentFailedTemplate({ orderNumber: "SHP-1", amount: 500, reason: "Declined" })],
    ["status", orderStatusTemplate({ orderNumber: "SHP-1", status: "SHIPPED" })],
    ["admin new order", adminNewOrderTemplate({ order })],
    ["admin new customer", adminNewCustomerTemplate({ customer: { name: "Asha", email: "a@b.com" } })],
    ["admin failed payment", adminPaymentFailedTemplate({ orderId: "ORD-1", amount: 500 })],
    [
      "admin review",
      adminNewReviewTemplate({ review: { author: "Asha", productName: "Tee", rating: 4, comment: "Nice" } }),
    ],
  ];

  for (const [label, template] of cases) {
    it(`renders ${label} with subject, html and text`, () => {
      assert.ok(template.subject.length > 0);
      assert.match(template.html, /SHOPPER/);
      assert.match(template.html, /<!doctype html>/i);
      assert.ok(template.text.length > 0);
    });
  }

  it("escapes customer supplied values", () => {
    const template = welcomeTemplate({ name: "<script>alert(1)</script>" });
    assert.ok(!template.html.includes("<script>alert(1)</script>"));
    assert.ok(template.html.includes("&lt;script&gt;"));
  });

  it("formats order money and items", () => {
    const template = orderConfirmationTemplate({ order });
    assert.match(template.html, /SHP-1/);
    assert.match(template.html, /Tee/);
    assert.match(template.html, /1,999/);
  });
});

describe("signed preference and reset tokens", () => {
  it("round-trips an unsubscribe token", () => {
    const token = createUnsubscribeToken("user-1");
    assert.equal(verifyUnsubscribeToken(token), "user-1");
  });

  it("rejects a tampered unsubscribe token", () => {
    const token = createUnsubscribeToken("user-1");
    const [id] = token.split(".");
    assert.equal(verifyUnsubscribeToken(`${id}.deadbeef`), null);
    assert.equal(verifyUnsubscribeToken("garbage"), null);
  });

  it("hashes reset tokens deterministically", () => {
    const { raw, hash } = generateResetToken();
    assert.ok(raw.length >= 20);
    assert.equal(hashResetToken(raw), hash);
    assert.notEqual(hashResetToken(`${raw}x`), hash);
  });
});

describe("email outbox enqueue", () => {
  let outbox;

  beforeEach(() => {
    outbox = makeEmailLog();
    patchPrisma({ emailLog: outbox.client });
  });
  afterEach(() => {
    restorePrisma();
    __resetEmailTransport();
  });

  it("queues one row per recipient", async () => {
    const rows = await enqueueEmail({
      type: "test",
      to: ["A@Example.com", "b@example.com", "not-an-email"],
      subject: "Hello",
      html: "<p>Hi</p>",
    });
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((row) => row.recipient).sort(),
      ["a@example.com", "b@example.com"],
    );
    assert.equal(outbox.rows.size, 2);
  });

  it("is idempotent per dedupe key and recipient", async () => {
    const first = await enqueueEmail({
      type: "order_confirmation",
      to: "a@example.com",
      subject: "Confirmed",
      html: "<p>1</p>",
      dedupeKey: "order:1",
    });
    const second = await enqueueEmail({
      type: "order_confirmation",
      to: "a@example.com",
      subject: "Confirmed",
      html: "<p>1</p>",
      dedupeKey: "order:1",
    });
    assert.equal(first[0].id, second[0].id);
    assert.equal(outbox.rows.size, 1);
  });

  it("never throws when the outbox write fails", async () => {
    patchPrisma({
      emailLog: { create: async () => { throw new Error("db down"); } },
    });
    await assert.doesNotReject(() =>
      enqueueEmail({ type: "x", to: "a@example.com", subject: "s", html: "h" }),
    );
  });
});

describe("email worker retries", () => {
  let outbox;

  beforeEach(() => {
    outbox = makeEmailLog();
    patchPrisma({ emailLog: outbox.client });
  });
  afterEach(() => {
    restorePrisma();
    __resetEmailTransport();
  });

  it("marks a successful send as SENT", async () => {
    await enqueueEmail({ type: "t", to: "a@example.com", subject: "s", html: "h" });
    __setEmailTransport(async () => "provider-1");
    const result = await processEmailQueue();
    assert.equal(result.processed, 1);
    const row = [...outbox.rows.values()][0];
    assert.equal(row.status, "SENT");
    assert.equal(row.provider, "test");
    assert.ok(row.sentAt);
  });

  it("retries with backoff, then succeeds", async () => {
    await enqueueEmail({ type: "t", to: "a@example.com", subject: "s", html: "h" });
    let calls = 0;
    __setEmailTransport(async () => {
      calls += 1;
      if (calls === 1) throw new Error("provider down");
      return "ok";
    });

    const now = new Date();
    await processEmailQueue({ now });
    let row = [...outbox.rows.values()][0];
    assert.equal(row.status, "QUEUED");
    assert.equal(row.attempts, 1);
    assert.match(row.lastError, /provider down/);
    assert.ok(new Date(row.scheduledAt) > now);

    await processEmailQueue({ now: new Date(Date.now() + 60_000) });
    row = [...outbox.rows.values()][0];
    assert.equal(row.status, "SENT");
    assert.equal(row.attempts, 2);
  });

  it("gives up after the maximum attempts", async () => {
    await enqueueEmail({ type: "t", to: "a@example.com", subject: "s", html: "h" });
    __setEmailTransport(async () => { throw new Error("still down"); });

    let now = new Date();
    for (let i = 0; i < 3; i += 1) {
      await processEmailQueue({ now });
      now = new Date(now.getTime() + 60 * 60_000);
    }

    const row = [...outbox.rows.values()][0];
    assert.equal(row.status, "FAILED");
    assert.equal(row.attempts, 3);
    assert.match(row.lastError, /still down/);
  });
});

describe("customer email preferences", () => {
  let store;

  beforeEach(() => {
    store = new Map();
    patchPrisma({
      emailPreference: {
        findUnique: async ({ where }) => store.get(where.userId) || null,
        create: async ({ data }) => {
          const row = { id: "pref-1", marketing: false, orderUpdates: true, ...data };
          store.set(data.userId, row);
          return row;
        },
        upsert: async ({ where, update, create }) => {
          const row = store.has(where.userId)
            ? { ...store.get(where.userId), ...update }
            : { id: "pref-1", ...create };
          store.set(where.userId, row);
          return row;
        },
      },
    });
  });
  afterEach(() => restorePrisma());

  it("defaults to transactional on, marketing off", async () => {
    const preference = await getEmailPreference("u1");
    assert.equal(preference.marketing, false);
    assert.equal(preference.orderUpdates, true);
    assert.equal(await marketingEnabled("u1"), false);
    assert.equal(await orderUpdatesEnabled("u1"), true);
  });

  it("persists an opt-in and an status opt-out", async () => {
    await updateEmailPreference("u1", { marketing: true, orderUpdates: false });
    assert.equal(await marketingEnabled("u1"), true);
    assert.equal(await orderUpdatesEnabled("u1"), false);
  });
});

describe("admin email settings", () => {
  let settings;

  beforeEach(() => {
    settings = makeAppSetting({ recipients: ["ops@example.com"], notifyNewOrder: false });
    patchPrisma({ appSetting: settings.client });
    delete process.env.ADMIN_EMAILS;
  });
  afterEach(() => restorePrisma());

  it("merges stored values over defaults", async () => {
    const current = await getAdminEmailSettings();
    assert.deepEqual(current.recipients, ["ops@example.com"]);
    assert.equal(current.notifyNewOrder, false);
    assert.equal(current.notifyNewCustomer, true);
  });

  it("validates and saves recipients and toggles", async () => {
    const saved = await updateAdminEmailSettings({
      recipients: ["bad", "Admin@Example.com"],
      notifyNewReview: false,
    });
    assert.deepEqual(saved.recipients, ["admin@example.com"]);
    assert.equal(saved.notifyNewReview, false);
    assert.deepEqual(settings.store.get("email.admin").value.recipients, [
      "admin@example.com",
    ]);
  });
});

describe("domain email triggers", () => {
  let outbox;
  let settings;

  const order = {
    id: "order-1",
    checkoutId: "ORD-1",
    orderNumber: "SHP-1",
    email: "customer@example.com",
    userId: "user-1",
    customerName: "Asha",
    total: 1999,
    subtotal: 1999,
    items: [{ name: "Tee", qty: 1, price: 1999, lineTotal: 1999 }],
  };

  beforeEach(() => {
    outbox = makeEmailLog();
    settings = makeAppSetting({ recipients: ["admin@example.com"] });
    patchPrisma({
      emailLog: outbox.client,
      appSetting: settings.client,
      emailPreference: {
        findUnique: async () => ({ marketing: false, orderUpdates: true }),
      },
    });
  });
  afterEach(() => {
    restorePrisma();
  });

  const types = () => [...outbox.rows.values()].map((row) => row.type).sort();

  it("queues welcome and admin new-customer mail", async () => {
    const user = { id: "u1", name: "Asha", email: "asha@example.com" };
    await queueWelcomeEmail(user);
    await queueAdminNewCustomer(user);
    assert.deepEqual(types(), ["admin_new_customer", "welcome"]);
  });

  it("queues order confirmation and admin alert, idempotently", async () => {
    await queueOrderConfirmation(order);
    await queueOrderConfirmation(order);
    await queueAdminNewOrder(order);
    await queueAdminNewOrder(order);
    assert.deepEqual(types(), ["admin_new_order", "order_confirmation"]);
  });

  it("queues payment success and failure to the customer and admins", async () => {
    const payment = {
      orderId: "ORD-2",
      email: "customer@example.com",
      userId: "user-1",
      amount: 500,
      failureReason: "Declined",
      razorpayPaymentId: "pay_1",
    };
    await queuePaymentSuccess(payment, null);
    await queuePaymentFailed(payment, "Declined");
    await queueAdminPaymentFailed(payment, "Declined");
    assert.deepEqual(types(), [
      "admin_payment_failed",
      "payment_failed",
      "payment_success",
    ]);
  });

  it("queues order status updates when the customer allows them", async () => {
    await queueOrderStatusUpdate(order, "SHIPPED", "On its way");
    assert.deepEqual(types(), ["order_status"]);
  });

  it("respects the order-updates opt-out", async () => {
    patchPrisma({
      emailPreference: {
        findUnique: async () => ({ marketing: false, orderUpdates: false }),
      },
    });
    await queueOrderStatusUpdate(order, "SHIPPED", "On its way");
    assert.deepEqual(types(), []);
  });

  it("queues an admin new-review alert", async () => {
    await queueAdminNewReview(
      { id: "r1", rating: 5, comment: "Love it", user: { name: "Asha Rao" } },
      { id: "p1", name: "Tee" },
    );
    assert.deepEqual(types(), ["admin_new_review"]);
  });
});

describe("password reset flow", () => {
  const user = {
    id: "user-1",
    name: "Asha",
    email: "asha@example.com",
    password: "old-hash",
  };
  let updatedUser;

  beforeEach(() => {
    const outbox = makeEmailLog();
    updatedUser = null;
    patchPrisma({
      emailLog: outbox.client,
      passwordResetToken: {
        create: async ({ data }) => ({ id: "prt-1", ...data }),
        deleteMany: async () => ({ count: 0 }),
        findUnique: async ({ where }) => globalThis.__resetRecord || null,
        update: async ({ data }) => ({ id: "prt-1", ...data }),
        updateMany: async () => ({ count: 1 }),
      },
      user: {
        findUnique: async () => user,
        update: async ({ data }) => {
          updatedUser = data;
          return { ...user, ...data };
        },
      },
    });
    globalThis.__resetRecord = null;
  });
  afterEach(() => {
    restorePrisma();
    delete globalThis.__resetRecord;
  });

  it("always answers generically for a forgot-password request", async () => {
    const res = fakeRes();
    await forgotPassword({ body: { email: user.email } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body.message, /if an account exists/i);
  });

  it("resets the password with a valid token", async () => {
    const { raw } = generateResetToken();
    globalThis.__resetRecord = {
      id: "prt-1",
      userId: user.id,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    const res = fakeRes();
    await resetPassword({ body: { token: raw, password: "new-password" } }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(updatedUser.password);
    assert.equal(await bcrypt.compare("new-password", updatedUser.password), true);
  });

  it("refuses an expired token", async () => {
    const { raw } = generateResetToken();
    globalThis.__resetRecord = {
      id: "prt-1",
      userId: user.id,
      usedAt: null,
      expiresAt: new Date(Date.now() - 1_000),
    };
    const res = fakeRes();
    await resetPassword({ body: { token: raw, password: "new-password" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(updatedUser, null);
  });

  it("refuses a short password", async () => {
    const res = fakeRes();
    await resetPassword({ body: { token: "x", password: "123" } }, res);
    assert.equal(res.statusCode, 400);
  });
});
