import { ORDER_STATUS, ORDER_TIMELINE } from "./format.js";

/**
 * Pure helpers behind the customer/admin tracking UI.
 *
 * Kept free of React so the timeline and shipment validation can be unit
 * tested directly with Node.
 */

export const stageLabel = (status) =>
  ORDER_STATUS[status]?.label || String(status || "");

export const stageTone = (status) =>
  ORDER_STATUS[status]?.tone || "bg-mist text-muted";

const clean = (value, max) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Accepts empty, or an absolute http(s) link. */
export const isValidTrackingUrl = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return true;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

export const hasShipment = (shipment = {}) =>
  Boolean(shipment?.courierName || shipment?.trackingNumber || shipment?.trackingUrl);

/** Validates the admin shipment form before it is sent to the API. */
export const normaliseShipmentForm = (input = {}) => {
  const courierName = clean(input.courierName, 80);
  const trackingNumber = clean(input.trackingNumber, 80);
  const trackingUrl = String(input.trackingUrl ?? "").trim();

  if (Boolean(courierName) !== Boolean(trackingNumber)) {
    return {
      error: "Add both a courier name and a tracking number, or leave both empty.",
    };
  }
  if (!isValidTrackingUrl(trackingUrl)) {
    return { error: "Tracking URL must start with http:// or https://" };
  }

  let estimatedDelivery = null;
  if (input.estimatedDelivery) {
    const date = new Date(input.estimatedDelivery);
    if (Number.isNaN(date.getTime())) {
      return { error: "Estimated delivery must be a valid date" };
    }
    estimatedDelivery = date.toISOString();
  }

  return {
    data: {
      courierName: courierName || null,
      trackingNumber: trackingNumber || null,
      trackingUrl: trackingUrl || null,
      estimatedDelivery,
    },
  };
};

const firstEvent = (events) => {
  const map = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    if (event && event.status && !map.has(event.status)) {
      map.set(event.status, event);
    }
  }
  return map;
};

const stageTime = (status, event, shipment, placedAt) => {
  if (status === "SHIPPED" && shipment?.shippedAt) return shipment.shippedAt;
  if (status === "DELIVERED" && shipment?.deliveredAt) return shipment.deliveredAt;
  if (event?.createdAt) return event.createdAt;
  if (status === "PLACED" && placedAt) return placedAt;
  return null;
};

/**
 * Builds the ordered tracking stages for an order.
 *
 * @param {{ status?: string, events?: object[], shipment?: object, placedAt?: string }} input
 * @returns {Array<{ key, label, tone, reached, current, at, description }>}
 */
export const buildTrackingTimeline = ({
  status,
  events = [],
  shipment = {},
  placedAt = null,
} = {}) => {
  const byStatus = firstEvent(events);
  const reachedIndex = status === "CANCELLED" ? -1 : ORDER_TIMELINE.indexOf(status);

  return ORDER_TIMELINE.map((key, index) => {
    const event = byStatus.get(key);
    const reached =
      Boolean(event) || (reachedIndex >= 0 && index <= reachedIndex);

    return {
      key,
      label: stageLabel(key),
      tone: stageTone(key),
      reached,
      current: key === status,
      at: reached ? stageTime(key, event, shipment, placedAt) : null,
      description: event?.message || event?.description || null,
    };
  });
};
