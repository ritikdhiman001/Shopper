import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  COMPARE_LIMIT,
  bestIndexes,
  bestValueId,
  removeCompareId,
  sanitizeCompare,
  toggleCompareId,
} from "../../frontend/src/lib/compare.js";

describe("sanitizeCompare", () => {
  it("returns an empty list for non-array input", () => {
    assert.deepEqual(sanitizeCompare(null), []);
    assert.deepEqual(sanitizeCompare("1,2,3"), []);
    assert.deepEqual(sanitizeCompare({ 0: "1" }), []);
  });

  it("drops empty, blank and non-scalar ids", () => {
    assert.deepEqual(
      sanitizeCompare(["1", "", "  ", null, undefined, {}, [], 2]),
      ["1", "2"],
    );
  });

  it("coerces numbers to strings and de-duplicates", () => {
    assert.deepEqual(sanitizeCompare([1, "1", 2, "2", 1]), ["1", "2"]);
  });

  it("caps the list at the compare limit", () => {
    const many = Array.from({ length: 10 }, (_, i) => String(i + 1));
    assert.equal(sanitizeCompare(many).length, COMPARE_LIMIT);
  });

  it("rejects absurdly long ids", () => {
    assert.deepEqual(sanitizeCompare(["a".repeat(201), "ok"]), ["ok"]);
  });
});

describe("toggleCompareId", () => {
  it("adds a new id", () => {
    assert.deepEqual(toggleCompareId([], "a"), { list: ["a"], status: "added" });
  });

  it("removes an existing id", () => {
    assert.deepEqual(toggleCompareId(["a", "b"], "a"), {
      list: ["b"],
      status: "removed",
    });
  });

  it("reports full without mutating when the limit is reached", () => {
    const full = ["1", "2", "3", "4"];
    assert.deepEqual(toggleCompareId(full, "5"), { list: full, status: "full" });
  });

  it("still allows removing when full", () => {
    const full = ["1", "2", "3", "4"];
    const result = toggleCompareId(full, "2");
    assert.equal(result.status, "removed");
    assert.deepEqual(result.list, ["1", "3", "4"]);
  });

  it("treats blank ids as no-ops", () => {
    assert.deepEqual(toggleCompareId(["a"], ""), { list: ["a"], status: "full" });
  });

  it("treats already-present ids beyond the cap as present", () => {
    const list = ["1", "2", "3", "4", "5"];
    const result = toggleCompareId(list, "4");
    assert.equal(result.status, "removed");
    assert.deepEqual(result.list, ["1", "2", "3"]);
  });
});

describe("removeCompareId", () => {
  it("removes a matching id", () => {
    assert.deepEqual(removeCompareId(["a", "b", "c"], "b"), ["a", "c"]);
  });

  it("is a no-op for unknown or blank ids", () => {
    assert.deepEqual(removeCompareId(["a"], "x"), ["a"]);
    assert.deepEqual(removeCompareId(["a"], ""), ["a"]);
  });
});

describe("bestIndexes", () => {
  it("returns every index holding the minimum", () => {
    assert.deepEqual(bestIndexes([5, 3, 3, 9], "min"), [1, 2]);
  });

  it("returns every index holding the maximum", () => {
    assert.deepEqual(bestIndexes([5, 3, 3, 9], "max"), [3]);
  });

  it("ignores non-finite values", () => {
    assert.deepEqual(bestIndexes([null, 4, "x", 2], "min"), [3]);
  });

  it("returns an empty list when nothing is comparable", () => {
    assert.deepEqual(bestIndexes([null, undefined, "x"], "min"), []);
    assert.deepEqual(bestIndexes([], "max"), []);
    assert.deepEqual(bestIndexes(null), []);
  });
});

describe("bestValueId", () => {
  it("returns null for an empty list", () => {
    assert.equal(bestValueId([]), null);
    assert.equal(bestValueId(), null);
  });

  it("picks the lowest price first", () => {
    const items = [
      { id: "a", price: 1000, discountPrice: 900, rating: 5 },
      { id: "b", price: 1000, discountPrice: 700, rating: 3 },
    ];
    assert.equal(bestValueId(items), "b");
  });

  it("breaks price ties by the higher rating", () => {
    const items = [
      { id: "a", price: 1000, discountPrice: 700, rating: 3 },
      { id: "b", price: 1000, discountPrice: 700, rating: 4.5 },
    ];
    assert.equal(bestValueId(items), "b");
  });

  it("breaks equal price and rating by the bigger discount", () => {
    const items = [
      { id: "a", price: 1000, discountPrice: 700, rating: 4 },
      { id: "b", price: 2000, discountPrice: 700, rating: 4 },
    ];
    assert.equal(bestValueId(items), "b");
  });

  it("handles missing prices without throwing", () => {
    const items = [
      { id: "a", price: 1000, discountPrice: null, rating: 4 },
      { id: "b", price: 1000, discountPrice: 800, rating: 2 },
    ];
    assert.equal(bestValueId(items), "b");
  });
});
