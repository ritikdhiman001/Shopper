import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  calculateOrder,
  COUPONS,
  FREE_SHIPPING_THRESHOLD,
  MAX_QUANTITY,
  SHIPPING_FEE,
} from "../src/lib/pricing.js";
import { validateEmail } from "../src/controller/newsletter/newsletterController.js";

const products = [
  { id: "p1", name: "Tee", price: 1999, discountPrice: 999, image: "a" },
  { id: "p2", name: "Jeans", price: 4999, discountPrice: 2499, image: "b" },
];

describe("calculateOrder", () => {
  it("prices a single line item from the database price", () => {
    const order = calculateOrder(products, [{ id: "p1", qty: 2 }]);
    assert.equal(order.subtotal, 1998);
    assert.equal(order.discount, 0);
    assert.equal(order.shipping, 0);
    assert.equal(order.total, 1998);
  });

  it("ignores any price the client tries to send", () => {
    const order = calculateOrder(
      products,
      [{ id: "p1", qty: 1, price: 1, discountPrice: 1, name: "Free" }],
    );
    assert.equal(order.items[0].price, 999);
    assert.equal(order.total, 999);
  });

  it("takes the name from the database, not the request", () => {
    const order = calculateOrder(products, [
      { id: "p1", qty: 1, name: "Totally Free Item" },
    ]);
    assert.equal(order.items[0].name, "Tee");
  });

  it("adds shipping below the free shipping threshold", () => {
    const order = calculateOrder(products, [{ id: "p1", qty: 1 }]);
    assert.equal(order.subtotal, 999);
    assert.equal(order.shipping, 0, "999 is at the threshold, so shipping is free");

    const small = calculateOrder(
      [{ id: "p3", name: "Cap", price: 500, discountPrice: 500, image: "c" }],
      [{ id: "p3", qty: 1 }],
    );
    assert.equal(small.shipping, SHIPPING_FEE);
    assert.equal(small.total, 500 + SHIPPING_FEE);
  });

  it("applies a percent coupon and then checks the shipping threshold", () => {
    // 10% off 999 -> 899, which is below the 999 threshold, so shipping is
    // charged on the discounted subtotal.
    const order = calculateOrder(
      products,
      [{ id: "p1", qty: 1 }],
      "shopper10",
    );
    assert.equal(order.subtotal, 999);
    assert.equal(order.discount, 100);
    assert.equal(order.shipping, SHIPPING_FEE);
    assert.equal(order.total, 899 + SHIPPING_FEE);
    assert.equal(order.coupon, "SHOPPER10");
  });

  it("waives shipping when the discounted subtotal reaches the threshold", () => {
    const order = calculateOrder(products, [{ id: "p2", qty: 1 }], "FLAT200");
    assert.equal(order.subtotal, 2499);
    assert.equal(order.discount, 200);
    assert.equal(order.shipping, 0);
    assert.equal(order.total, 2299);
  });

  it("applies a flat coupon without exceeding the subtotal", () => {
    const order = calculateOrder(
      [{ id: "p4", name: "Cap", price: 100, discountPrice: 100, image: "d" }],
      [{ id: "p4", qty: 1 }],
      "FLAT200",
    );
    assert.equal(order.discount, 100);
    assert.equal(order.total, SHIPPING_FEE);
  });

  it("ignores an unknown coupon code", () => {
    const order = calculateOrder(products, [{ id: "p1", qty: 1 }], "FREE-MONEY");
    assert.equal(order.discount, 0);
    assert.equal(order.coupon, null);
  });

  it("honours the free shipping coupon", () => {
    const order = calculateOrder(
      [{ id: "p4", name: "Cap", price: 100, discountPrice: 100, image: "d" }],
      [{ id: "p4", qty: 1 }],
      "FREESHIP",
    );
    assert.equal(order.shipping, 0);
    assert.equal(order.total, 100);
  });

  it("charges a flat shipping fee below the threshold", () => {
    const order = calculateOrder(
      [{ id: "p4", name: "Cap", price: 100, discountPrice: 100, image: "d" }],
      [{ id: "p4", qty: 1 }],
    );
    assert.equal(order.shipping, SHIPPING_FEE);
    assert.equal(order.total, 100 + SHIPPING_FEE);
  });

  it("skips products that are not in the database", () => {
    const order = calculateOrder(products, [{ id: "unknown", qty: 1 }]);
    assert.equal(order.items.length, 0);
    assert.equal(order.total, 0);
  });

  it("clamps the quantity to the per-product maximum", () => {
    const order = calculateOrder(products, [{ id: "p1", qty: 999 }]);
    assert.equal(order.items[0].qty, MAX_QUANTITY);
  });

  it("rounds money to two decimals", () => {
    const order = calculateOrder(
      [{ id: "p5", name: "Odd", price: 10.5, discountPrice: 3.33, image: "e" }],
      [{ id: "p5", qty: 3 }],
    );
    assert.equal(order.subtotal, 9.99);
    assert.equal(order.total, 9.99 + SHIPPING_FEE);
  });

  it("exposes a coupon table the server controls", () => {
    assert.ok(COUPONS.SHOPPER10);
    assert.ok(COUPONS.FLAT200);
    assert.ok(COUPONS.FREESHIP);
    assert.equal(FREE_SHIPPING_THRESHOLD, 999);
  });
});

describe("validateEmail", () => {
  it("normalises a valid address", () => {
    assert.deepEqual(validateEmail("  Shopper@Example.COM "), {
      value: "shopper@example.com",
    });
  });

  it("rejects an empty address", () => {
    assert.match(validateEmail("").error, /Enter your email/i);
  });

  it("rejects a malformed address", () => {
    assert.match(validateEmail("nope").error, /valid email/i);
  });

  it("rejects an over-long address", () => {
    const long = `${"a".repeat(250)}@example.com`;
    assert.match(validateEmail(long).error, /too long/i);
  });
});
