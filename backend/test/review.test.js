import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import {
  validateReview,
  moderateReview,
  listProductReviews,
} from "../src/controller/review/reviewController.js";
import { summariseRatings } from "../src/lib/ratings.js";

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

const tokenFor = (id = "user-1", role = "USER") =>
  jwt.sign({ id, role }, process.env.USERSECRETKEY, { expiresIn: "1h" });

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const jsonPost = (path, body, token) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? auth(token) : {}),
    },
    body: JSON.stringify(body),
  });

const jsonPut = (path, body, token) =>
  fetch(`${baseUrl}${path}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? auth(token) : {}),
    },
    body: JSON.stringify(body),
  });

const reviewRow = (overrides = {}) => ({
  id: "review-1",
  rating: 4,
  title: "Lovely fabric",
  comment: "Fits well and feels great.",
  images: [],
  status: "APPROVED",
  userId: "user-1",
  productId: "product-1",
  createdAt: new Date("2026-03-01T10:00:00Z"),
  updatedAt: new Date("2026-03-01T10:00:00Z"),
  user: { id: "user-1", name: "Asha Rao", email: "asha@example.com" },
  ...overrides,
});

describe("validateReview", () => {
  const valid = { rating: 5, title: "Great", comment: "Really lovely piece" };

  it("accepts a well formed review", () => {
    assert.equal(validateReview(valid), null);
  });

  it("requires a whole rating between one and five", () => {
    for (const rating of [0, 6, 3.5, "abc"]) {
      assert.match(validateReview({ ...valid, rating }), /1 to 5/);
    }
  });

  it("requires a comment", () => {
    assert.match(validateReview({ ...valid, comment: "  " }), /few words/);
  });

  it("caps the comment length", () => {
    assert.match(
      validateReview({ ...valid, comment: "x".repeat(2001) }),
      /2000/,
    );
  });

  it("caps the title length", () => {
    assert.match(validateReview({ ...valid, title: "x".repeat(121) }), /120/);
  });

  it("treats a missing title as optional", () => {
    assert.equal(validateReview({ rating: 4, comment: "Nice one here" }), null);
  });
});

describe("summariseRatings", () => {
  it("averages only valid stars", () => {
    const summary = summariseRatings([
      { rating: 5 },
      { rating: 4 },
      { rating: 0 },
      { rating: 7 },
      { rating: "4" },
    ]);
    assert.equal(summary.reviewCount, 3);
    assert.equal(summary.rating, 4.3);
    assert.deepEqual(summary.distribution, { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 });
  });

  it("returns zeroes for no rows", () => {
    const summary = summariseRatings([]);
    assert.equal(summary.rating, 0);
    assert.equal(summary.reviewCount, 0);
  });
});

describe("review route protection", () => {
  it("rejects an unauthenticated create", async () => {
    const res = await jsonPost("/api/clothes/product-1/reviews", {
      rating: 5,
      comment: "Nice product here",
    });
    assert.equal(res.status, 401);
  });

  it("rejects unauthenticated admin listing", async () => {
    const res = await fetch(`${baseUrl}/api/admin/reviews`);
    assert.equal(res.status, 401);
  });

  it("rejects a signed-in customer on admin routes", async () => {
    const res = await fetch(`${baseUrl}/api/admin/reviews`, {
      headers: auth(tokenFor("user-1", "USER")),
    });
    assert.equal(res.status, 403);
  });

  it("rejects an unauthenticated delete", async () => {
    const res = await fetch(`${baseUrl}/api/reviews/review-1`, {
      method: "DELETE",
    });
    assert.equal(res.status, 401);
  });
});

describe("public review listing validation", () => {
  it("rejects an unknown sort", async () => {
    const res = await fetch(
      `${baseUrl}/api/clothes/product-1/reviews?sort=random`,
    );
    assert.equal(res.status, 400);
  });

  it("rejects a star filter outside one to five", async () => {
    const res = await fetch(
      `${baseUrl}/api/clothes/product-1/reviews?rating=9`,
    );
    assert.equal(res.status, 400);
  });
});

describe("review write flow with mocked prisma", () => {
  const original = {
    clothes: prisma.clothes,
    review: prisma.review,
  };
  let created;

  beforeEach(() => {
    created = null;
    prisma.clothes = {
      findUnique: async () => ({ id: "product-1" }),
      findMany: original.clothes.findMany,
    };
    prisma.review = {
      findUnique: async () => null,
      findMany: async () => [],
      count: async () => 0,
      create: async ({ data }) => {
        created = data;
        return reviewRow({ ...data, status: "APPROVED" });
      },
      update: async ({ data }) => {
        created = data;
        return reviewRow({ ...data });
      },
      delete: async () => reviewRow(),
    };
  });

  after(() => {
    prisma.clothes = original.clothes;
    prisma.review = original.review;
  });

  it("creates a review against the signed-in user", async () => {
    const res = await jsonPost(
      "/api/clothes/product-1/reviews",
      { rating: 4, title: "Lovely", comment: "Fits well and feels great." },
      tokenFor("user-9"),
    );

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.author, "Asha");
    assert.equal(created.userId, "user-9");
    assert.equal(created.productId, "product-1");
    assert.equal(created.rating, 4);
  });

  it("rejects a duplicate review with 409", async () => {
    prisma.review.create = async () => {
      const error = new Error("Unique constraint failed");
      error.code = "P2002";
      throw error;
    };

    const res = await jsonPost(
      "/api/clothes/product-1/reviews",
      { rating: 4, comment: "Fits well and feels great." },
      tokenFor("user-9"),
    );
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.match(body.message, /already reviewed/i);
  });

  it("rejects editing another customer's review with 403", async () => {
    prisma.review.findUnique = async () =>
      reviewRow({ userId: "someone-else" });

    const res = await jsonPut(
      "/api/reviews/review-1",
      { rating: 3, comment: "Changed my mind here" },
      tokenFor("user-9"),
    );
    assert.equal(res.status, 403);
  });

  it("sends an edited rejected review back to pending", async () => {
    prisma.review.findUnique = async () =>
      reviewRow({ userId: "user-9", status: "REJECTED" });

    const res = await jsonPut(
      "/api/reviews/review-1",
      { rating: 3, comment: "Changed my mind here" },
      tokenFor("user-9"),
    );
    assert.equal(res.status, 200);
    assert.equal(created.status, "PENDING");
  });

  it("deletes a customer's own review", async () => {
    prisma.review.findUnique = async () => reviewRow({ userId: "user-9" });

    const res = await fetch(`${baseUrl}/api/reviews/review-1`, {
      method: "DELETE",
      headers: auth(tokenFor("user-9")),
    });
    assert.equal(res.status, 200);
  });

  it("lets an admin delete any review", async () => {
    prisma.review.findUnique = async () => reviewRow({ userId: "someone" });

    const res = await fetch(`${baseUrl}/api/reviews/review-1`, {
      method: "DELETE",
      headers: auth(tokenFor("admin-1", "ADMIN")),
    });
    assert.equal(res.status, 200);
  });

  it("rejects moderating with an unknown status", async () => {
    const res = await jsonPut(
      "/api/admin/reviews/review-1",
      { status: "DELETED" },
      tokenFor("admin-1", "ADMIN"),
    );
    assert.equal(res.status, 400);
  });

  it("publishes a pending review", async () => {
    const res = await jsonPut(
      "/api/admin/reviews/review-1",
      { status: "APPROVED" },
      tokenFor("admin-1", "ADMIN"),
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.status, "APPROVED");
  });
});

describe("product review listing aggregates", () => {
  const original = { clothes: prisma.clothes, review: prisma.review };

  beforeEach(() => {
    prisma.clothes = {
      findUnique: async () => ({ id: "product-1" }),
      findMany: original.clothes.findMany,
    };
    prisma.review = {
      findMany: async (args) => {
        if (args?.select?.rating && !args?.include) {
          return [{ rating: 5 }, { rating: 4 }, { rating: 4 }];
        }
        return [
          reviewRow({ id: "r1", rating: 5 }),
          reviewRow({ id: "r2", rating: 4 }),
        ];
      },
      count: async () => 2,
    };
  });

  after(() => {
    prisma.clothes = original.clothes;
    prisma.review = original.review;
  });

  it("returns approved reviews with a rating summary and pagination", async () => {
    const res = await fetch(`${baseUrl}/api/clothes/product-1/reviews`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.length, 2);
    assert.equal(body.summary.rating, 4.3);
    assert.equal(body.summary.reviewCount, 3);
    assert.equal(body.pagination.total, 2);
    assert.equal(body.pagination.hasMore, false);
  });

  it("returns 404 for a missing product", async () => {
    prisma.clothes.findUnique = async () => null;
    const res = await fetch(`${baseUrl}/api/clothes/missing/reviews`);
    assert.equal(res.status, 404);
  });

  it("decorates the catalogue with real ratings", async () => {
    prisma.clothes.findMany = async () => [
      { id: "product-1", name: "Tee", category: "MEN" },
      { id: "product-2", name: "Shirt", category: "MEN" },
    ];
    prisma.review.findMany = async () => [
      { productId: "product-1", rating: 5 },
      { productId: "product-1", rating: 4 },
    ];

    const res = await fetch(`${baseUrl}/api/clothes`);
    assert.equal(res.status, 200);
    const body = await res.json();
    const tee = body.data.find((item) => item.id === "product-1");
    const shirt = body.data.find((item) => item.id === "product-2");
    assert.equal(tee.rating, 4.5);
    assert.equal(tee.reviewCount, 2);
    assert.equal(shirt.rating, 0);
    assert.equal(shirt.reviewCount, 0);
  });
});

describe("controller unit guards", () => {
  it("keeps page size within the public maximum", async () => {
    const fakeRes = {
      statusCode: 0,
      payload: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.payload = payload;
        return this;
      },
    };

    const original = { clothes: prisma.clothes, review: prisma.review };
    prisma.clothes = { findUnique: async () => ({ id: "p1" }) };
    prisma.review = {
      findMany: async () => [],
      count: async () => 0,
    };

    await listProductReviews(
      { params: { id: "p1" }, query: { limit: "500" } },
      fakeRes,
    );

    prisma.clothes = original.clothes;
    prisma.review = original.review;

    assert.equal(fakeRes.statusCode, 200);
    assert.equal(fakeRes.payload.pagination.limit, 20);
  });

  it("rejects an unknown moderation status at the controller", async () => {
    const fakeRes = {
      statusCode: 0,
      payload: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.payload = payload;
        return this;
      },
    };

    await moderateReview({ params: { id: "r1" }, body: { status: "NOPE" } }, fakeRes);
    assert.equal(fakeRes.statusCode, 400);
  });
});
