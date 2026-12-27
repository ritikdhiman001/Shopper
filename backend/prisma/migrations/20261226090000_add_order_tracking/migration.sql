-- Advanced order tracking.
--
-- Safe to re-run: enum values and columns use IF NOT EXISTS, and the new
-- EmailLog table is created without touching existing data.

-- 1. A parcel passes through PACKED before it is handed to the courier.
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PACKED' BEFORE 'SHIPPED';

-- 2. Shipment snapshot on the existing Order table (all nullable).
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "courierName" TEXT,
  ADD COLUMN IF NOT EXISTS "trackingNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "trackingUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "estimatedDelivery" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "shippedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Order_trackingNumber_idx"
  ON "Order" ("trackingNumber");

-- 3. Idempotent email outbox for shipment and delivery notifications.
CREATE TABLE IF NOT EXISTS "EmailLog" (
  "id"        TEXT NOT NULL,
  "orderId"   TEXT,
  "type"      TEXT NOT NULL,
  "recipient" TEXT,
  "subject"   TEXT NOT NULL,
  "body"      TEXT,
  "status"    TEXT NOT NULL DEFAULT 'QUEUED',
  "dedupeKey" TEXT,
  "sentAt"    TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "EmailLog_dedupeKey_key"
  ON "EmailLog" ("dedupeKey");

CREATE INDEX IF NOT EXISTS "EmailLog_orderId_idx"
  ON "EmailLog" ("orderId");

CREATE INDEX IF NOT EXISTS "EmailLog_type_createdAt_idx"
  ON "EmailLog" ("type", "createdAt");
