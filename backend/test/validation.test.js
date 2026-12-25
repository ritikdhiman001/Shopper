import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { validateProduct } from "../src/controller/clothes/clotheController.js";
import {
  validatePayment,
  DIRECT_PAYMENT_METHODS,
  PAYMENT_METHODS,
} from "../src/controller/payment/paymentController.js";
import { validateOnlinePayment } from "../src/controller/payment/razorpayController.js";

const validProduct = {
  name: "Oversized Tee",
  description: "A comfortable everyday tee.",
  category: "MEN",
  price: 1999,
  discountPrice: 999,
};

describe("validateProduct", () => {
  it("accepts a well formed product", () => {
    assert.equal(validateProduct(validProduct), null);
  });

  it("requires a name", () => {
    assert.match(
      validateProduct({ ...validProduct, name: "  " }),
      /name is required/i,
    );
  });

  it("requires a description", () => {
    assert.match(
      validateProduct({ ...validProduct, description: "" }),
      /description is required/i,
    );
  });

  it("rejects unknown categories", () => {
    assert.match(
      validateProduct({ ...validProduct, category: "UNISEX" }),
      /Category must be one of/i,
    );
  });

  it("rejects non positive prices", () => {
    assert.match(
      validateProduct({ ...validProduct, price: 0 }),
      /Price must be a positive number/i,
    );
    assert.match(
      validateProduct({ ...validProduct, discountPrice: -5 }),
      /Discount price must be a positive number/i,
    );
  });

  it("rejects a discount price above the original price", () => {
    assert.match(
      validateProduct({ ...validProduct, discountPrice: 2999 }),
      /cannot be greater/i,
    );
  });
});

describe("validatePayment", () => {
  const validPayment = {
    orderId: "order_123",
    method: "upi",
    items: [{ id: "p1", qty: 1 }],
  };

  it("accepts a well formed payment", () => {
    assert.equal(validatePayment(validPayment), null);
  });

  it("supports every documented method", () => {
    for (const method of PAYMENT_METHODS) {
      assert.equal(validatePayment({ ...validPayment, method }), null);
    }
  });

  it("requires an order id", () => {
    assert.match(
      validatePayment({ ...validPayment, orderId: "" }).message,
      /Order id is required/i,
    );
  });

  it("ignores any amount the client sends", () => {
    // The amount is recomputed from database prices, so a tampered amount
    // must not cause the request to be rejected — and must never be used.
    assert.equal(validatePayment({ ...validPayment, amount: 1 }), null);
    assert.equal(validatePayment({ ...validPayment, amount: -500 }), null);
  });

  it("rejects unsupported methods", () => {
    assert.match(
      validatePayment({ ...validPayment, method: "crypto" }).message,
      /Unsupported payment method/i,
    );
  });

  it("requires at least one item", () => {
    assert.match(
      validatePayment({ ...validPayment, items: [] }).message,
      /at least one item/i,
    );
  });

  it("rejects an item without a product reference", () => {
    assert.match(
      validatePayment({ ...validPayment, items: [{ qty: 1 }] }).message,
      /must reference a product/i,
    );
  });

  it("rejects a quantity below one", () => {
    assert.match(
      validatePayment({ ...validPayment, items: [{ id: "p1", qty: 0 }] }).message,
      /at least 1/i,
    );
  });

  it("rejects a quantity above the per-product limit", () => {
    assert.match(
      validatePayment({ ...validPayment, items: [{ id: "p1", qty: 99 }] })
        .message,
      /cannot exceed 10/i,
    );
  });

  it("rejects too many line items", () => {
    const items = Array.from({ length: 60 }, (_, i) => ({
      id: `p${i}`,
      qty: 1,
    }));
    assert.match(
      validatePayment({ ...validPayment, items }).message,
      /at most 50 items/i,
    );
  });

  it("rejects a malformed email address", () => {
    assert.match(
      validatePayment({ ...validPayment, email: "not-an-email" }).message,
      /valid email/i,
    );
  });

  it("only allows cash on delivery to be recorded directly", () => {
    assert.deepEqual(DIRECT_PAYMENT_METHODS, ["cod"]);
    // UPI and card are paid through Razorpay, so they are never settled by
    // the legacy endpoint.
    for (const method of PAYMENT_METHODS) {
      if (method === "cod") continue;
      assert.ok(
        !DIRECT_PAYMENT_METHODS.includes(method),
        `${method} must go through Razorpay`,
      );
    }
  });
});

describe("validateOnlinePayment", () => {
  const valid = {
    orderId: "order_123",
    method: "upi",
    items: [{ id: "p1", qty: 1 }],
    attemptKey: "attempt_key_1234",
  };

  it("accepts a well formed online payment", () => {
    assert.equal(validateOnlinePayment(valid), null);
  });

  it("requires an attempt key", () => {
    assert.match(
      validateOnlinePayment({ ...valid, attemptKey: "" }).message,
      /attempt key/i,
    );
  });

  it("rejects a malformed attempt key", () => {
    assert.match(
      validateOnlinePayment({ ...valid, attemptKey: "sh" }).message,
      /attempt key/i,
    );
  });

  it("rejects cash on delivery as an online method", () => {
    assert.match(
      validateOnlinePayment({ ...valid, method: "cod" }).message,
      /Unsupported payment method/i,
    );
  });

  it("ignores any amount the client sends", () => {
    assert.equal(validateOnlinePayment({ ...valid, amount: 1 }), null);
  });
});
