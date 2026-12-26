/**
 * Profile, address-book and authorization tests.
 *
 * The pure validation/serialisation tests always run. The API tests run
 * against the real configured database and are skipped when none is present,
 * mirroring `live-db.test.js`. Every record created here is removed in `after`.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import prisma from "../PrismaClient.js";
import app from "../app.js";
import {
  EDITABLE_PROFILE_FIELDS,
  serialiseAddress,
  serialiseProfile,
  validateAddressInput,
  validateProfileInput,
} from "../src/lib/profile.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe("profile validation", () => {
  it("canonicalises a valid profile", () => {
    const result = validateProfileInput({
      name: "  Aarav   Sharma ",
      email: "  AARAV@Example.com ",
      phone: "+91 98765 43210",
    });
    assert.equal(result.valid, true);
    assert.equal(result.values.name, "Aarav Sharma");
    assert.equal(result.values.email, "aarav@example.com");
    assert.equal(result.values.phone, "+919876543210");
  });

  it("rejects a missing name, bad email and bad phone", () => {
    const result = validateProfileInput({ name: "1", email: "nope", phone: "123" });
    assert.equal(result.valid, false);
    assert.match(result.errors.name, /letters|short/i);
    assert.match(result.errors.email, /valid email/i);
    assert.ok(result.errors.phone);
  });

  it("never treats role, id or avatar as editable fields", () => {
    assert.deepEqual(EDITABLE_PROFILE_FIELDS, ["name", "email", "phone"]);
    const result = validateProfileInput({
      name: "Test User",
      email: "test@example.com",
      phone: "+919876543210",
      role: "ADMIN",
      id: "attacker",
      avatarUrl: "https://evil.example/x.png",
    });
    assert.equal(result.values.role, undefined);
    assert.equal(result.values.id, undefined);
    assert.equal(result.values.avatarUrl, undefined);
  });

  it("validates an address for the selected country", () => {
    const result = validateAddressInput({
      label: "Home",
      name: "Aarav Sharma",
      phone: "+919876543210",
      address: "12 MG Road",
      country: "IN",
      state: "Karnataka",
      city: "Bengaluru",
      zip: "560001",
    });
    assert.equal(result.valid, true);
    assert.equal(result.values.country, "IN");
  });

  it("rejects an address with a postal code that is wrong for the country", () => {
    const result = validateAddressInput({
      name: "Aarav Sharma",
      phone: "+919876543210",
      address: "12 MG Road",
      country: "IN",
      state: "Karnataka",
      city: "Bengaluru",
      zip: "ABC",
    });
    assert.equal(result.valid, false);
    assert.match(result.errors.zip, /postal/i);
  });

  it("serialises a profile without the password hash", () => {
    const json = serialiseProfile({
      id: "u1",
      name: "A",
      email: "a@example.com",
      phone: "+911234567890",
      password: "$2b$10$hash",
      role: "USER",
    });
    assert.equal(json.password, undefined);
    assert.equal(json.id, "u1");
  });

  it("serialises an address with its default flag", () => {
    const json = serialiseAddress({ id: "a1", isDefault: true, area: null });
    assert.equal(json.isDefault, true);
    assert.equal(json.area, "");
  });
});

// ---------------------------------------------------------------------------
// API tests against the real database.
// ---------------------------------------------------------------------------

const RUN_ID = `profile-${Date.now()}`;
const emails = [`${RUN_ID}-a@example.com`, `${RUN_ID}-b@example.com`];

let server;
let baseUrl;
let users = [];
let tokenA;
let tokenB;
let sparseUserId = "";

const apiFetch = (path, { method = "GET", body, token, headers = {} } = {}) =>
  fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

before(async () => {
  if (!hasDatabase) return;

  const password = await bcrypt.hash("Password1", 10);
  users = await Promise.all(
    emails.map((email, index) =>
      prisma.user.create({
        data: {
          name: `Profile Tester ${index + 1}`,
          email,
          phone: "+919876543210",
          address: "12 MG Road, Bengaluru",
          password,
          role: "USER",
        },
      }),
    ),
  );

  tokenA = jwt.sign({ id: users[0].id, role: "USER" }, process.env.USERSECRETKEY);
  tokenB = jwt.sign({ id: users[1].id, role: "USER" }, process.env.USERSECRETKEY);

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!hasDatabase) return;
  if (users.length) {
    const ids = users.map((user) => user.id);
    await prisma.address.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  if (sparseUserId) {
    await prisma.address.deleteMany({ where: { userId: sparseUserId } });
    await prisma.user.deleteMany({ where: { id: sparseUserId } });
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

describe("profile API authorization", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  it("rejects unauthenticated requests", async () => {
    const res = await apiFetch("/profile");
    assert.equal(res.status, 401);
  });

  it("returns only the signed-in customer's own profile", async () => {
    const res = await apiFetch("/profile", { token: tokenA });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.profile.id, users[0].id);
    assert.equal(body.data.profile.email, emails[0]);
    assert.equal(body.data.profile.password, undefined);
    assert.deepEqual(body.data.addresses, []);
  });

  it("returns an empty address list for a customer with no addresses", async () => {
    const res = await apiFetch("/profile/addresses", { token: tokenA });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.data, []);
  });

  it("serves a profile whose optional fields are missing", async () => {
    // A customer created before the profile fields existed has no phone and no
    // avatar. The API must still answer with a complete, null-safe shape.
    const email = `${RUN_ID}-sparse@example.com`;
    const sparse = await prisma.user.create({
      data: {
        name: "Sparse Shopper",
        email,
        phone: "",
        address: "",
        password: await bcrypt.hash("Password1", 10),
        role: "USER",
      },
    });
    sparseUserId = sparse.id;
    const sparseToken = jwt.sign(
      { id: sparse.id, role: "USER" },
      process.env.USERSECRETKEY,
    );

    const res = await apiFetch("/profile", { token: sparseToken });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.profile.id, sparse.id);
    assert.equal(body.data.profile.avatarUrl, null);
    assert.equal(body.data.profile.phone, "");
    assert.deepEqual(body.data.addresses, []);

    const list = await apiFetch("/profile/addresses", { token: sparseToken });
    assert.equal(list.status, 200);
    assert.deepEqual((await list.json()).data, []);
  });

  it("updates editable fields but ignores role and id", async () => {
    const res = await apiFetch("/profile", {
      method: "PUT",
      token: tokenA,
      body: {
        name: "  Renamed   Shopper ",
        email: emails[0],
        phone: "+91 91234 56789",
        role: "ADMIN",
        id: "attacker-controlled",
        avatarUrl: "https://evil.example/x.png",
      },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.name, "Renamed Shopper");
    assert.equal(body.data.phone, "+919123456789");
    assert.equal(body.data.role, "USER");
    assert.equal(body.data.id, users[0].id);

    const row = await prisma.user.findUnique({ where: { id: users[0].id } });
    assert.equal(row.role, "USER");
    assert.equal(row.avatarUrl, null);
  });

  it("refuses to take another customer's email", async () => {
    const res = await apiFetch("/profile", {
      method: "PUT",
      token: tokenA,
      body: { name: "Renamed Shopper", email: emails[1], phone: "+919123456789" },
    });
    assert.equal(res.status, 400);
  });

  it("rejects an invalid phone number", async () => {
    const res = await apiFetch("/profile", {
      method: "PUT",
      token: tokenA,
      body: { name: "Renamed Shopper", email: emails[0], phone: "12345" },
    });
    assert.equal(res.status, 400);
  });
});

describe("profile password API", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  it("requires the correct current password", async () => {
    const res = await apiFetch("/profile/password", {
      method: "PUT",
      token: tokenB,
      body: { currentPassword: "wrong", newPassword: "NewPassword1" },
    });
    assert.equal(res.status, 400);
  });

  it("changes the password when the current one matches", async () => {
    const res = await apiFetch("/profile/password", {
      method: "PUT",
      token: tokenB,
      body: { currentPassword: "Password1", newPassword: "NewPassword1" },
    });
    assert.equal(res.status, 200);

    const row = await prisma.user.findUnique({ where: { id: users[1].id } });
    assert.equal(await bcrypt.compare("NewPassword1", row.password), true);
  });
});

describe("address API", { skip: !hasDatabase && "no DATABASE_URL" }, () => {
  let firstAddressId;
  let secondAddressId;

  const baseAddress = {
    label: "Home",
    name: "Renamed Shopper",
    phone: "+919123456789",
    address: "12 MG Road",
    country: "IN",
    state: "Karnataka",
    city: "Bengaluru",
    area: "Indiranagar",
    zip: "560001",
  };

  it("creates the first address and makes it the default", async () => {
    const res = await apiFetch("/profile/addresses", {
      method: "POST",
      token: tokenA,
      body: baseAddress,
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.isDefault, true);
    firstAddressId = body.data.id;
  });

  it("rejects an address with an invalid postal code", async () => {
    const res = await apiFetch("/profile/addresses", {
      method: "POST",
      token: tokenA,
      body: { ...baseAddress, zip: "nope" },
    });
    assert.equal(res.status, 400);
  });

  it("creates a second default address and unsets the first", async () => {
    const res = await apiFetch("/profile/addresses", {
      method: "POST",
      token: tokenA,
      body: { ...baseAddress, label: "Work", isDefault: true },
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    secondAddressId = body.data.id;
    assert.equal(body.data.isDefault, true);

    const list = await apiFetch("/profile/addresses", { token: tokenA });
    const addresses = (await list.json()).data;
    const defaults = addresses.filter((address) => address.isDefault);
    assert.equal(defaults.length, 1);
    assert.equal(defaults[0].id, secondAddressId);
  });

  it("prevents another customer from editing an address", async () => {
    const res = await apiFetch(`/profile/addresses/${firstAddressId}`, {
      method: "PUT",
      token: tokenB,
      body: { ...baseAddress, city: "Hijacked" },
    });
    assert.equal(res.status, 404);

    const row = await prisma.address.findUnique({ where: { id: firstAddressId } });
    assert.equal(row.city, "Bengaluru");
  });

  it("prevents another customer from deleting an address", async () => {
    const res = await apiFetch(`/profile/addresses/${firstAddressId}`, {
      method: "DELETE",
      token: tokenB,
    });
    assert.equal(res.status, 404);

    const row = await prisma.address.findUnique({ where: { id: firstAddressId } });
    assert.ok(row, "the address must still exist");
  });

  it("lets the owner set a different default", async () => {
    const res = await apiFetch(
      `/profile/addresses/${firstAddressId}/default`,
      { method: "PUT", token: tokenA },
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.isDefault, true);

    const other = await prisma.address.findUnique({ where: { id: secondAddressId } });
    assert.equal(other.isDefault, false);
  });

  it("promotes a remaining address when the default is deleted", async () => {
    const res = await apiFetch(`/profile/addresses/${firstAddressId}`, {
      method: "DELETE",
      token: tokenA,
    });
    assert.equal(res.status, 200);

    const remaining = await prisma.address.findUnique({
      where: { id: secondAddressId },
    });
    assert.equal(remaining.isDefault, true);
  });
});
