import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";

import app from "../app.js";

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

describe("login rate limiting", () => {
  it("blocks repeated attempts with 429", async () => {
    const attempt = () =>
      fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nobody@example.com", password: "x" }),
      });

    const responses = [];
    for (let i = 0; i < 12; i += 1) {
      responses.push(await attempt());
    }

    const blocked = responses.filter((r) => r.status === 429);
    assert.ok(blocked.length > 0, "expected some requests to be rate limited");

    const limited = blocked[0];
    assert.equal(limited.headers.get("x-ratelimit-limit"), "10");
    assert.ok(Number(limited.headers.get("x-ratelimit-remaining")) === 0);
    assert.ok(limited.headers.get("retry-after"));

    const body = await limited.json();
    assert.equal(body.success, false);
    assert.match(body.message, /too many requests/i);
  });
});

describe("newsletter endpoint", () => {
  it("rejects an invalid email with 400", async () => {
    const res = await fetch(`${baseUrl}/api/newsletter`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /valid email/i);
  });

  it("rejects a missing email with 400", async () => {
    const res = await fetch(`${baseUrl}/api/newsletter`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });
});

describe("admin subscriber listing", () => {
  it("requires authentication", async () => {
    const res = await fetch(`${baseUrl}/api/admin/subscribers`);
    assert.equal(res.status, 401);
  });

  it("rejects an invalid token with 401", async () => {
    const res = await fetch(`${baseUrl}/api/admin/subscribers`, {
      headers: { Authorization: "Bearer not-a-real-token" },
    });
    assert.equal(res.status, 401);
  });
});

describe("razorpay secrets never reach the browser", () => {
  const publicPaths = [
    "/api/payments/razorpay/config",
    "/api/payments/razorpay/order",
    "/api/payments/razorpay/verify",
  ];

  for (const path of publicPaths) {
    it(`keeps the key secret out of ${path}`, async () => {
      const res = await fetch(`${baseUrl}${path}`, {
        method: path.includes("config") ? "GET" : "POST",
        headers: { "Content-Type": "application/json" },
        body: path.includes("config") ? undefined : JSON.stringify({}),
      });

      const text = await res.text();
      const secret = process.env.RAZORPAY_KEY_SECRET;
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

      if (secret) {
        assert.ok(
          !text.includes(secret),
          "the key secret must never be returned to the browser",
        );
      }
      if (webhookSecret) {
        assert.ok(
          !text.includes(webhookSecret),
          "the webhook secret must never be returned to the browser",
        );
      }
    });
  }
});
