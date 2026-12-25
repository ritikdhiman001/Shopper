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

describe("API health", () => {
  it("reports ok", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.status, "ok");
  });
});

describe("unknown API routes", () => {
  it("returns 404 JSON", async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /not found/i);
  });
});

describe("protected admin routes", () => {
  const routes = [
    { path: "/api/clothes", method: "POST" },
    { path: "/api/admin/users", method: "GET" },
    { path: "/api/admin/payments", method: "GET" },
    { path: "/api/admin/overviewdata", method: "GET" },
  ];

  for (const { path, method } of routes) {
    it(`rejects unauthenticated access to ${method} ${path}`, async () => {
      const res = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(res.status, 401);
    });
  }
});

describe("public routes", () => {
  it("rejects a registration without a name", async () => {
    const res = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com" }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  it("rejects a login without credentials", async () => {
    const res = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });
});

describe("payment validation endpoint", () => {
  it("rejects a payment with no order id", async () => {
    const res = await fetch(`${baseUrl}/api/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 100, method: "upi", items: [{ id: "1" }] }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /order id/i);
  });
});
