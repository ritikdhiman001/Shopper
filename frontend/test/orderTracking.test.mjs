import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildTrackingTimeline,
  hasShipment,
  isValidTrackingUrl,
  normaliseShipmentForm,
} from "../src/lib/orderTracking.js";
import {
  ORDER_TIMELINE,
  formatDateTime,
  orderStage,
} from "../src/lib/format.js";

describe("order timeline constants", () => {
  it("includes the PACKED stage between processing and shipping", () => {
    assert.deepEqual(ORDER_TIMELINE, [
      "PLACED",
      "CONFIRMED",
      "PROCESSING",
      "PACKED",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]);
    assert.equal(orderStage("PACKED"), 3);
    assert.equal(orderStage("DELIVERED"), 6);
    assert.equal(orderStage("CANCELLED"), -1);
  });

  it("formats timestamps for the timeline", () => {
    assert.match(formatDateTime("2026-12-26T10:30:00Z"), /2026/);
    assert.equal(formatDateTime(null), "");
    assert.equal(formatDateTime("not-a-date"), "");
  });
});

describe("buildTrackingTimeline", () => {
  it("marks reached stages and the current stage", () => {
    const stages = buildTrackingTimeline({
      status: "PROCESSING",
      events: [
        { status: "PLACED", message: "Order placed", createdAt: "2026-12-01T10:00:00Z" },
        { status: "CONFIRMED", message: "Confirmed", createdAt: "2026-12-01T11:00:00Z" },
      ],
      placedAt: "2026-12-01T10:00:00Z",
    });

    const placed = stages.find((s) => s.key === "PLACED");
    const processing = stages.find((s) => s.key === "PROCESSING");
    const shipped = stages.find((s) => s.key === "SHIPPED");

    assert.equal(placed.reached, true);
    assert.equal(processing.reached, true);
    assert.equal(processing.current, true);
    assert.equal(placed.at, "2026-12-01T10:00:00Z");
    assert.equal(shipped.reached, false);
    assert.equal(shipped.at, null);
  });

  it("prefers real shipment timestamps over events", () => {
    const stages = buildTrackingTimeline({
      status: "DELIVERED",
      events: [{ status: "SHIPPED", message: "Shipped", createdAt: "2026-12-20T09:00:00Z" }],
      shipment: {
        shippedAt: "2026-12-21T09:00:00Z",
        deliveredAt: "2026-12-24T15:00:00Z",
      },
    });
    assert.equal(stages.find((s) => s.key === "SHIPPED").at, "2026-12-21T09:00:00Z");
    assert.equal(stages.find((s) => s.key === "DELIVERED").at, "2026-12-24T15:00:00Z");
    assert.equal(stages.find((s) => s.key === "DELIVERED").current, true);
  });

  it("does not mark future stages for a cancelled order", () => {
    const stages = buildTrackingTimeline({
      status: "CANCELLED",
      events: [{ status: "PLACED", message: "Placed", createdAt: "2026-12-01T10:00:00Z" }],
    });
    assert.equal(stages.find((s) => s.key === "PLACED").reached, true);
    assert.equal(stages.find((s) => s.key === "CONFIRMED").reached, false);
    assert.equal(stages.some((s) => s.current), false);
  });

  it("exposes the event message as the stage description", () => {
    const stages = buildTrackingTimeline({
      status: "SHIPPED",
      events: [{ status: "SHIPPED", message: "Shipped via Blue Dart · BD-1", createdAt: "2026-12-20T00:00:00Z" }],
    });
    assert.match(stages.find((s) => s.key === "SHIPPED").description, /Blue Dart/);
  });
});

describe("shipment helpers", () => {
  it("detects whether real shipment data exists", () => {
    assert.equal(hasShipment({}), false);
    assert.equal(hasShipment({ courierName: "DHL" }), true);
    assert.equal(hasShipment({ trackingUrl: "https://x.test/1" }), true);
  });

  it("accepts only http(s) tracking URLs", () => {
    assert.equal(isValidTrackingUrl(""), true);
    assert.equal(isValidTrackingUrl("https://courier.test/x"), true);
    assert.equal(isValidTrackingUrl("http://courier.test/x"), true);
    assert.equal(isValidTrackingUrl("javascript:alert(1)"), false);
    assert.equal(isValidTrackingUrl("not a url"), false);
  });

  it("validates a complete shipment form", () => {
    const parsed = normaliseShipmentForm({
      courierName: "  Blue Dart ",
      trackingNumber: " BD-1 ",
      trackingUrl: "https://x.test/1",
      estimatedDelivery: "2026-12-30",
    });
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.data.courierName, "Blue Dart");
    assert.equal(parsed.data.trackingNumber, "BD-1");
    assert.match(parsed.data.estimatedDelivery, /^2026-12-30/);
  });

  it("rejects half-filled and unsafe shipments", () => {
    assert.match(normaliseShipmentForm({ courierName: "DHL" }).error, /both/i);
    assert.match(
      normaliseShipmentForm({ trackingUrl: "javascript:alert(1)" }).error,
      /http/i,
    );
    assert.match(
      normaliseShipmentForm({ estimatedDelivery: "nope" }).error,
      /date/i,
    );
  });
});
