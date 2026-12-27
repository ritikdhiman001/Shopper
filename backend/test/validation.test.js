import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { validateProduct } from "../src/controller/clothes/clotheController.js";
import {
  validatePayment,
  DIRECT_PAYMENT_METHODS,
  PAYMENT_METHODS,
} from "../src/controller/payment/paymentController.js";
import { validateOnlinePayment } from "../src/controller/payment/razorpayController.js";
import {
  E164_PATTERN,
  validateAddress,
  validateCountry,
  validateDelivery,
  validateEmail,
  validatePhone,
  validatePostal,
} from "../src/lib/validation.js";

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

describe("server-side phone validation", () => {
  it("accepts E.164 numbers for India, US and UK", () => {
    assert.equal(validatePhone("+919876543210"), "");
    assert.equal(validatePhone("+14155552671"), "");
    assert.equal(validatePhone("+442079460958"), "");
  });

  it("accepts legacy national numbers", () => {
    assert.equal(validatePhone("9876543210"), "");
  });

  it("rejects incomplete or malformed numbers", () => {
    for (const bad of ["", "   ", "abc", "+", "+91", "12", "+91987"]) {
      assert.notEqual(validatePhone(bad), "", bad);
    }
  });

  it("rejects a number that is too long", () => {
    assert.notEqual(validatePhone("+91" + "9".repeat(20)), "");
  });

  it("enforces the country's national length", () => {
    // +91 followed by 9 digits is not a valid Indian number.
    assert.match(validatePhone("+91987654321"), /digits/i);
  });

  it("only accepts a leading plus or plain digits", () => {
    assert.equal(E164_PATTERN.test("+919876543210"), true);
    assert.equal(E164_PATTERN.test("919876543210"), false);
  });
});

describe("server-side email validation", () => {
  it("rejects invalid and incomplete addresses", () => {
    for (const bad of ["", "  ", "a@b", "not-an-email", "@example.com"]) {
      assert.notEqual(validateEmail(bad), "", bad);
    }
  });

  it("accepts a normal address", () => {
    assert.equal(validateEmail("shopper@example.co.in"), "");
  });
});

describe("server-side address validation", () => {
  it("rejects numbers-only addresses", () => {
    assert.match(validateAddress("123456"), /valid address/i);
  });

  it("rejects whitespace-only addresses", () => {
    assert.match(validateAddress("    "), /required/i);
  });

  it("accepts a real address", () => {
    assert.equal(validateAddress("12 MG Road, Pune"), "");
  });
});

describe("server-side postal validation", () => {
  it("accepts valid per-country codes", () => {
    assert.equal(validatePostal("110001", "IN"), "");
    assert.equal(validatePostal("90210", "US"), "");
    assert.equal(validatePostal("SW1A 1AA", "GB"), "");
    assert.equal(validatePostal("K1A 0B1", "CA"), "");
  });

  it("rejects invalid per-country codes", () => {
    assert.match(validatePostal("ABC", "IN"), /valid India/i);
    assert.match(validatePostal("9021", "US"), /valid United States/i);
    assert.match(validatePostal("12345", "GB"), /valid United Kingdom/i);
  });

  it("accepts an optional code for countries without postal codes", () => {
    assert.equal(validatePostal("00000", "AE"), "");
  });
});

describe("server-side country validation", () => {
  it("accepts known codes and rejects unknown ones", () => {
    assert.equal(validateCountry("IN"), "");
    assert.equal(validateCountry("us"), "");
    assert.match(validateCountry("ZZ"), /valid country/i);
    assert.match(validateCountry(""), /required/i);
  });
});

describe("validateDelivery (checkout bypass guard)", () => {
  it("accepts a complete valid delivery block", () => {
    assert.equal(
      validateDelivery({
        name: "Aarav Sharma",
        phone: "+919876543210",
        address: "12 MG Road",
        city: "Pune",
        state: "MH",
        zip: "411001",
        country: "IN",
      }),
      "",
    );
  });

  it("rejects an invalid phone", () => {
    assert.match(
      validateDelivery({ phone: "123", country: "IN", zip: "411001" }),
      /valid phone|digits/i,
    );
  });

  it("rejects an invalid postal code for the country", () => {
    assert.match(
      validateDelivery({ phone: "+919876543210", country: "US", zip: "9021" }),
      /valid United States/i,
    );
  });

  it("rejects an unknown country", () => {
    assert.match(
      validateDelivery({ phone: "+919876543210", country: "ZZ" }),
      /valid country/i,
    );
  });

  it("allows a partial delivery block (nothing supplied is invalid)", () => {
    assert.equal(validateDelivery({ name: "Aarav" }), "");
  });
});
