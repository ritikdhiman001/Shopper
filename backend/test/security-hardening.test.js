/**
 * Regression tests for the P0 security fixes.
 *
 * Every test here fails if the fix it covers is reverted.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import { resetRateLimits } from "../src/middleware/rateLimit.js";
import { tokenFor } from "./helpers/tokens.js";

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

/** Runs a block with a temporary environment. */
const withEnv = async (vars, fn) => {
  const previous = {};
  for (const [key, value] of Object.entries(vars)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

const get = (path, headers = {}) =>
  fetch(`${baseUrl}${path}`, { headers });

const postJson = (path, body, headers = {}) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

const pngBytes = (size = 32) => {
  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const filler = crypto.randomBytes(Math.max(0, size - signature.length));
  return Buffer.concat([signature, filler]);
};

const uploadFile = (field, buffer, filename, type) => {
  const form = new FormData();
  form.append(field, new Blob([buffer], { type }), filename);
  return form;
};

describe("CORS is restricted to configured origins", () => {
  it("allows a configured origin", async () => {
    await withEnv(
      { NODE_ENV: "production", CLIENT_ORIGINS: "https://shop.example" },
      async () => {
        const res = await get("/api/health", {
          Origin: "https://shop.example",
        });
        assert.equal(
          res.headers.get("access-control-allow-origin"),
          "https://shop.example",
        );
      },
    );
  });

  it("refuses an unknown origin in production", async () => {
    await withEnv(
      { NODE_ENV: "production", CLIENT_ORIGINS: "https://shop.example" },
      async () => {
        const res = await get("/api/health", {
          Origin: "https://evil.example",
        });
        assert.equal(res.headers.get("access-control-allow-origin"), null);
      },
    );
  });

  it("refuses every cross-origin request when production has no allow list", async () => {
    await withEnv(
      { NODE_ENV: "production", CLIENT_ORIGINS: undefined },
      async () => {
        const res = await get("/api/health", {
          Origin: "https://shop.example",
        });
        assert.equal(res.headers.get("access-control-allow-origin"), null);
      },
    );
  });

  it("still serves clients that send no Origin header", async () => {
    await withEnv(
      { NODE_ENV: "production", CLIENT_ORIGINS: "https://shop.example" },
      async () => {
        const res = await get("/api/health");
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("access-control-allow-origin"), null);
      },
    );
  });
});

describe("session tokens are verified strictly", () => {
  it("rejects a token signed with a different algorithm", async () => {
    const token = jwt.sign(
      { id: "user-1", role: "ADMIN" },
      process.env.USERSECRETKEY,
      { algorithm: "HS512", expiresIn: "1h" },
    );
    const res = await get("/api/profile", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(res.status, 401);
  });

  it("rejects a token without the expected issuer and audience", async () => {
    const token = jwt.sign(
      { id: "user-1", role: "USER" },
      process.env.USERSECRETKEY,
      { expiresIn: "1h" },
    );
    const res = await get("/api/profile", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(res.status, 401);
  });

  it("rejects a token sent with a different scheme", async () => {
    const token = tokenFor("user-1", "USER");
    const res = await get("/api/profile", {
      Authorization: `Basic ${token}`,
    });
    assert.equal(res.status, 401);
  });

  it("rejects an expired token", async () => {
    const token = jwt.sign(
      { id: "user-1", role: "USER" },
      process.env.USERSECRETKEY,
      { expiresIn: "-1s" },
    );
    const res = await get("/api/profile", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.match(body.message, /expired/i);
  });

  it("accepts a token signed by the application", async () => {
    const token = tokenFor("user-1", "USER");
    // The request reaches the payment validation, so the token was accepted.
    const res = await postJson(
      "/api/payments",
      { amount: 100, method: "upi", items: [{ id: "1" }] },
      { Authorization: `Bearer ${token}` },
    );
    assert.equal(res.status, 400);
  });

  it("answers a non-admin token on an admin route with 403", async () => {
    const token = tokenFor("user-1", "USER");
    const res = await get("/api/admin/users", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /permission/i);
  });
});

describe("login does not reveal which accounts exist", () => {
  const password = "correct-horse-battery";
  const passwordHash = bcrypt.hashSync(password, 10);
  const existingUser = {
    id: "user-enum-1",
    name: "Known",
    email: "known@example.com",
    role: "USER",
    password: passwordHash,
  };

  const originalFindUnique = prisma.user.findUnique;

  beforeEach(() => {
    prisma.user.findUnique = async () => existingUser;
  });

  after(() => {
    prisma.user.findUnique = originalFindUnique;
  });

  it("returns the same message for an unknown address", async () => {
    prisma.user.findUnique = async () => null;
    const res = await postJson("/api/login", {
      email: "nobody@example.com",
      password: "wrong-password",
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.message, "Invalid email or password");
    assert.doesNotMatch(body.message, /not registered/i);
  });

  it("returns the same message and status for a wrong password", async () => {
    const res = await postJson("/api/login", {
      email: "known@example.com",
      password: "wrong-password",
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.message, "Invalid email or password");
  });

  it("still signs in a known account with the right password", async () => {
    const res = await postJson("/api/login", {
      email: "known@example.com",
      password,
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.token, "a session token is expected");
    const claims = jwt.decode(body.token);
    assert.equal(claims.id, existingUser.id);
    assert.equal(claims.role, "USER");
    assert.equal(claims.iss, "shopper-api");
    assert.equal(claims.aud, "shopper-web");
    assert.ok(claims.jti, "every session token gets its own id");
  });
});

describe("an account cannot be attacked from many addresses", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("blocks repeated attempts on one email even from new addresses", async () => {
    const statuses = [];
    for (let i = 0; i < 14; i += 1) {
      const res = await postJson(
        "/api/login",
        { email: "victim@example.com", password: "guess" },
        { "X-Forwarded-For": `203.0.113.${i + 1}` },
      );
      statuses.push(res.status);
    }
    assert.ok(
      statuses.includes(429),
      "one email must be limited across client addresses",
    );
  });
});

describe("admin routes are rate limited", () => {  beforeEach(() => {
    resetRateLimits();
  });

  it("blocks a flood of admin requests with 429", async () => {
    await withEnv({ ADMIN_READ_RATE_LIMIT: "3" }, async () => {
      const statuses = [];
      for (let i = 0; i < 6; i += 1) {
        const res = await get("/api/admin/users");
        statuses.push(res.status);
        if (res.status === 429) {
          assert.equal(res.headers.get("x-ratelimit-limit"), "3");
          assert.ok(res.headers.get("retry-after"));
          const body = await res.json();
          assert.equal(body.success, false);
          assert.match(body.message, /too many requests/i);
        }
      }
      assert.ok(
        statuses.includes(429),
        "the admin route must rate limit a flood",
      );
    });
  });

  it("leaves the rate limit configurable through the environment", async () => {
    resetRateLimits();
    await withEnv({ ADMIN_READ_RATE_LIMIT: "1000" }, async () => {
      const res = await get("/api/admin/users");
      assert.equal(res.headers.get("x-ratelimit-limit"), "1000");
    });
  });
});

describe("uploads are validated by type and by signature", () => {
  const auth = { Authorization: `Bearer ${tokenFor("user-1", "USER")}` };

  it("rejects a file that is not an image", async () => {
    const res = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "POST",
      headers: auth,
      body: uploadFile(
        "avatar",
        Buffer.from("<?php echo 'hello'; ?>"),
        "avatar.png",
        "image/png",
      ),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /not a valid image/i);
  });

  it("rejects a file whose bytes do not match the declared type", async () => {
    const res = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "POST",
      headers: auth,
      body: uploadFile(
        "avatar",
        Buffer.from("not really a jpeg"),
        "avatar.jpg",
        "image/jpeg",
      ),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /not a valid image|mismatch/i);
  });

  it("rejects a file that is not an allowed image type", async () => {
    const res = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "POST",
      headers: auth,
      body: uploadFile(
        "avatar",
        Buffer.from("%PDF-1.4"),
        "avatar.pdf",
        "application/pdf",
      ),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /jpeg, png, gif or webp/i);
  });

  it("rejects an avatar that is too large", async () => {
    const res = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "POST",
      headers: auth,
      body: uploadFile(
        "avatar",
        pngBytes(3 * 1024 * 1024),
        "avatar.png",
        "image/png",
      ),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /too large/i);
  });

  it("rejects a file above the hard size limit", async () => {
    const res = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "POST",
      headers: auth,
      body: uploadFile(
        "avatar",
        pngBytes(6 * 1024 * 1024),
        "avatar.png",
        "image/png",
      ),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /too large/i);
  });

  it("accepts a real image and moves on to the upload", async () => {
    const res = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "POST",
      headers: auth,
      body: uploadFile("avatar", pngBytes(), "avatar.png", "image/png"),
    });
    // The upload passes validation; the request then continues to the storage
    // step, which is not configured in the test environment.
    assert.notEqual(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.doesNotMatch(
      body.message,
      /not a valid image|does not match|too large|mismatch/i,
    );
  });
});
