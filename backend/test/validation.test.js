import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { validateProduct } from "../src/controller/clothes/clotheController.js";
import {
  validatePayment,
  PAYMENT_METHODS,
} from "../src/controller/payment/paymentController.js";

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
    amount: 999,
    method: "upi",
    items: [{ id: "p1", name: "Oversized Tee", price: 999, qty: 1 }],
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
      validatePayment({ ...validPayment, orderId: "" }),
      /Order id is required/i,
    );
  });

  it("requires a positive amount", () => {
    assert.match(
      validatePayment({ ...validPayment, amount: 0 }),
      /positive number/i,
    );
    assert.match(
      validatePayment({ ...validPayment, amount: "abc" }),
      /positive number/i,
    );
  });

  it("rejects unsupported methods", () => {
    assert.match(
      validatePayment({ ...validPayment, method: "crypto" }),
      /Unsupported payment method/i,
    );
  });

  it("requires at least one item", () => {
    assert.match(
      validatePayment({ ...validPayment, items: [] }),
      /at least one item/i,
    );
  });
});
