-- Country-aware delivery.
--
-- The checkout now captures the delivery country so phone and postal codes
-- can be validated against the right format. Both columns are nullable so
-- existing orders are untouched.

ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "country" TEXT;

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "country" TEXT;
