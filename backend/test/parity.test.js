import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  COUPONS,
  FREE_SHIPPING_THRESHOLD,
  MAX_QUANTITY,
  SHIPPING_FEE,
} from "../src/lib/pricing.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.join(here, "..", "..", "frontend", "src");

const readFrontend = (relativePath) =>
  readFileSync(path.join(frontendDir, relativePath), "utf8");

describe("frontend and backend pricing agree", () => {
  it("uses the same free shipping threshold", () => {
    const source = readFrontend("lib/format.js");
    const match = /FREE_SHIPPING_THRESHOLD = (\d+)/.exec(source);
    assert.ok(match, "FREE_SHIPPING_THRESHOLD not found in the frontend");
    assert.equal(Number(match[1]), FREE_SHIPPING_THRESHOLD);
  });

  it("uses the same shipping fee", () => {
    const source = readFrontend("lib/format.js");
    const match = /SHIPPING_FEE = (\d+)/.exec(source);
    assert.ok(match, "SHIPPING_FEE not found in the frontend");
    assert.equal(Number(match[1]), SHIPPING_FEE);
  });

  it("uses the same maximum quantity", () => {
    const source = readFrontend("lib/format.js");
    const match = /MAX_QUANTITY = (\d+)/.exec(source);
    assert.ok(match, "MAX_QUANTITY not found in the frontend");
    assert.equal(Number(match[1]), MAX_QUANTITY);
  });

  it("uses the same coupon table", () => {
    const source = readFrontend("Context/ShopState.js");
    const block = /export const COUPONS = \{([\s\S]*?)\n\};/.exec(source);
    assert.ok(block, "COUPONS table not found in the frontend");

    const frontendCoupons = {};
    const entryPattern = /(\w+):\s*\{\s*type:\s*"(\w+)",\s*value:\s*([\d.]+)/g;
    let match;
    while ((match = entryPattern.exec(block[1])) !== null) {
      frontendCoupons[match[1]] = { type: match[2], value: Number(match[3]) };
    }

    // Only the type and the value affect the money — the label is
    // presentational and may legitimately differ between the two apps.
    const strip = (table) =>
      Object.fromEntries(
        Object.entries(table).map(([code, rule]) => [
          code,
          { type: rule.type, value: rule.value },
        ]),
      );

    assert.deepEqual(strip(frontendCoupons), strip(COUPONS));
  });

  it("computes the total with the same expression", () => {
    const source = readFrontend("Context/ShopContext.jsx");
    const match = /const total = ([^;]+);/.exec(source);
    assert.ok(match, "total expression not found in the frontend");
    assert.equal(
      match[1].trim(),
      "Math.round((discountedSubtotal + shipping) * 100) / 100",
    );
  });
});
