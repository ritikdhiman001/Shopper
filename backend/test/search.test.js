import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import app from "../app.js";
import prisma from "../PrismaClient.js";
import {
  MAX_QUERY_LENGTH,
  normaliseQuery,
  parseSearchParams,
  queryTokens,
  relatedSearches,
  suggestionTerms,
} from "../src/controller/search/searchController.js";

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

const getJson = async (path) => {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
};

describe("normaliseQuery", () => {
  it("trims, flattens whitespace and strips control characters", () => {
    assert.equal(normaliseQuery("  white \n\t shirt\u0000 "), "white shirt");
  });

  it("caps extremely long queries", () => {
    assert.equal(normaliseQuery("a".repeat(500)).length, MAX_QUERY_LENGTH);
  });

  it("handles empty values", () => {
    assert.equal(normaliseQuery(undefined), "");
    assert.equal(normaliseQuery(null), "");
  });
});

describe("parseSearchParams", () => {
  it("fills safe defaults", () => {
    const { value } = parseSearchParams({});
    assert.equal(value.q, "");
    assert.equal(value.sort, "relevance");
    assert.equal(value.page, 1);
    assert.equal(value.limit, 12);
    assert.equal(value.category, null);
    assert.equal(value.rating, null);
  });

  it("accepts valid filters", () => {
    const { value } = parseSearchParams({
      q: "shirt",
      category: "men",
      minPrice: "500",
      maxPrice: "2000",
      rating: "4",
      sort: "price-asc",
      page: "2",
      limit: "24",
    });
    assert.equal(value.category, "MEN");
    assert.equal(value.minPrice, 500);
    assert.equal(value.maxPrice, 2000);
    assert.equal(value.rating, 4);
    assert.equal(value.sort, "price-asc");
    assert.equal(value.page, 2);
    assert.equal(value.limit, 24);
  });

  it("rejects unknown categories and sorts", () => {
    assert.match(parseSearchParams({ category: "UNISEX" }).error, /Category/);
    assert.match(parseSearchParams({ sort: "random" }).error, /Sort/);
  });

  it("rejects invalid prices and inverted ranges", () => {
    assert.match(parseSearchParams({ minPrice: "-1" }).error, /positive/);
    assert.match(
      parseSearchParams({ minPrice: "900", maxPrice: "100" }).error,
      /Minimum price/,
    );
  });

  it("rejects an invalid rating", () => {
    assert.match(parseSearchParams({ rating: "6" }).error, /1 to 5/);
    assert.match(parseSearchParams({ rating: "3.5" }).error, /1 to 5/);
  });

  it("caps page size and normalises the page", () => {
    const { value } = parseSearchParams({ limit: "500", page: "0" });
    assert.equal(value.limit, 48);
    assert.equal(value.page, 1);
  });
});

describe("queryTokens", () => {
  it("skips short tokens and assigns a distance budget", () => {
    const tokens = queryTokens("a of white shrit jackets");
    assert.deepEqual(tokens, [
      { token: "white", maxDistance: 2 },
      { token: "shrit", maxDistance: 2 },
      { token: "jackets", maxDistance: 2 },
    ]);
  });

  it("limits the number of fuzzy tokens", () => {
    const tokens = queryTokens("alpha bravo charlie delta echo foxtrot");
    assert.equal(tokens.length, 5);
  });
});

describe("relatedSearches", () => {
  it("puts matched categories first and excludes the query", () => {
    const related = relatedSearches("shirt", [
      { category: "MEN" },
      { category: "MEN" },
    ]);
    assert.equal(related[0], "men");
    assert.ok(!related.some((term) => term === "shirt"));
    assert.ok(related.length <= 6);
  });

  it("still offers popular terms when nothing matched", () => {
    const related = relatedSearches("zzzz", []);
    assert.ok(related.length > 0);
  });
});

describe("suggestionTerms", () => {
  it("returns popular searches for an empty query", () => {
    const terms = suggestionTerms("", []);
    assert.ok(terms.length > 0);
    assert.ok(terms.every((term) => term.length > 0));
  });

  it("builds prefix terms from catalogue names", () => {
    const terms = suggestionTerms("hood", ["Men Black Hooded Sweatshirt"]);
    assert.ok(terms.includes("hooded"));
  });

  it("matches curated phrases containing the query", () => {
    const terms = suggestionTerms("shirt", []);
    assert.ok(terms.some((term) => term.includes("shirt")));
  });
});

describe("search validation routes", () => {
  const cases = [
    ["/api/search?category=UNISEX", /Category/],
    ["/api/search?sort=random", /Sort/],
    ["/api/search?rating=9", /1 to 5/],
    ["/api/search?minPrice=900&maxPrice=100", /Minimum price/],
    ["/api/search/suggestions?q=%00%01", /valid search term/],
  ];

  for (const [path, message] of cases) {
    it(`rejects ${path}`, async () => {
      const { status, body } = await getJson(path);
      assert.equal(status, 400);
      assert.match(body.message, message);
    });
  }

  it("returns an empty, helpful payload when there is no query", async () => {
    const { status, body } = await getJson("/api/search");
    assert.equal(status, 200);
    assert.deepEqual(body.data, []);
    assert.ok(body.related.length > 0);
  });

  it("returns popular suggestions when the query is empty", async () => {
    const { status, body } = await getJson("/api/search/suggestions");
    assert.equal(status, 200);
    assert.deepEqual(body.products, []);
    assert.ok(body.suggestions.length > 0);
  });
});

describe("search with a mocked database", () => {
  const originalQueryRaw = prisma.$queryRaw;
  const state = {};

  const textOf = (query) => (query?.strings ? query.strings.join(" ") : "");

  beforeEach(() => {
    Object.assign(state, {
      rows: [],
      count: 0,
      fuzzyRows: [],
      fuzzyCount: 0,
      didYouMean: [],
      suggestionProducts: [],
      names: [],
    });

    prisma.$queryRaw = async (query) => {
      const text = textOf(query);
      const fuzzy = /levenshtein/i.test(text);

      if (/SELECT\s+COUNT\(\*\)::int/i.test(text)) {
        return [{ count: fuzzy ? state.fuzzyCount : state.count }];
      }
      if (/FROM "Clothes"\s+WHERE\s+word_similarity/i.test(text)) {
        return state.didYouMean;
      }
      if (/ORDER BY "createdAt" DESC LIMIT 120/i.test(text)) {
        return state.names;
      }
      if (/levenshtein/i.test(text)) {
        return state.fuzzyRows;
      }
      if (/c\.name ILIKE/i.test(text) && /LIMIT 6/i.test(text)) {
        return state.suggestionProducts;
      }
      if (/c\.id, c\.name/i.test(text)) {
        return state.rows;
      }
      return [];
    };
  });

  after(() => {
    prisma.$queryRaw = originalQueryRaw;
  });

  it("returns results, pagination and related terms", async () => {
    state.count = 2;
    state.rows = [
      {
        id: "p1",
        name: "White Shirt",
        category: "MEN",
        rating: 4.5,
        reviewCount: 2,
      },
    ];

    const { status, body } = await getJson("/api/search?q=shirt");
    assert.equal(status, 200);
    assert.equal(body.data.length, 1);
    assert.equal(body.pagination.total, 2);
    assert.equal(body.pagination.hasMore, false);
    assert.equal(body.fuzzy, false);
    assert.ok(body.related.length > 0);
  });

  it("falls back to edit distance when exact search finds nothing", async () => {
    state.count = 0;
    state.rows = [];
    state.fuzzyCount = 1;
    state.fuzzyRows = [
      { id: "p1", name: "White Shirt", category: "MEN", rating: 0, reviewCount: 0 },
    ];

    const { status, body } = await getJson("/api/search?q=shrit");
    assert.equal(status, 200);
    assert.equal(body.fuzzy, true);
    assert.equal(body.pagination.total, 1);
    assert.equal(body.data[0].name, "White Shirt");
  });

  it("suggests a correction when nothing matches at all", async () => {
    state.count = 0;
    state.rows = [];
    state.fuzzyCount = 0;
    state.fuzzyRows = [];
    state.didYouMean = [{ name: "Men Solid Shirt" }];

    const { status, body } = await getJson("/api/search?q=zzzz");
    assert.equal(status, 200);
    assert.equal(body.pagination.total, 0);
    assert.equal(body.didYouMean, "Men Solid Shirt");
  });

  it("returns autocomplete products and term suggestions", async () => {
    state.suggestionProducts = [
      { id: "p1", name: "Men Hooded Sweatshirt", category: "MEN" },
    ];
    state.names = [{ name: "Men Hooded Sweatshirt" }];

    const { status, body } = await getJson("/api/search/suggestions?q=hood");
    assert.equal(status, 200);
    assert.equal(body.products.length, 1);
    assert.ok(body.suggestions.includes("hooded"));
  });

  it("applies category, price and rating filters to the query", async () => {
    state.count = 1;
    state.rows = [
      { id: "p1", name: "Shirt", category: "MEN", rating: 5, reviewCount: 1 },
    ];

    let captured = "";
    const mock = prisma.$queryRaw;
    prisma.$queryRaw = async (query) => {
      if (/c\.id, c\.name/i.test(textOf(query))) captured = textOf(query);
      return mock(query);
    };

    await getJson(
      "/api/search?q=shirt&category=MEN&minPrice=100&maxPrice=500&rating=4",
    );
    assert.match(captured, /c\.category =/);
    assert.match(captured, /"discountPrice" >=/);
    assert.match(captured, /"discountPrice" <=/);
    assert.match(captured, /avg_rating/);
  });
});

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe("live full-text search", { skip: !hasDatabase }, () => {
  const name = `Zedtron Qa Searchable Jacket ${Date.now()}`;
  let productId;

  before(async () => {
    const product = await prisma.clothes.create({
      data: {
        name,
        price: 2000,
        discountPrice: 1500,
        description: "A temporary product created to verify search indexing.",
        image: "https://example.com/search-test.jpg",
        category: "MEN",
      },
    });
    productId = product.id;
  });

  after(async () => {
    if (productId) {
      await prisma.clothes.deleteMany({ where: { id: productId } });
    }
  });

  it("finds the product through full-text search", async () => {
    const { status, body } = await getJson("/api/search?q=Zedtron");
    assert.equal(status, 200);
    assert.ok(body.data.some((item) => item.id === productId));
  });

  it("tolerates a transposed typo through the fuzzy fallback", async () => {
    const { status, body } = await getJson("/api/search?q=Zedtorn");
    assert.equal(status, 200);
    assert.ok(body.data.some((item) => item.id === productId));
  });

  it("returns the product in autocomplete", async () => {
    const { status, body } = await getJson(
      "/api/search/suggestions?q=Zedtron",
    );
    assert.equal(status, 200);
    assert.ok(body.products.some((item) => item.id === productId));
  });
});
