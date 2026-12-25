-- Sales analytics group completed payments (PAID/PENDING) by date. A
-- composite index lets Postgres scan one contiguous slice per status instead
-- of filtering every payment ever recorded.
CREATE INDEX IF NOT EXISTS "Payment_status_createdAt_idx"
  ON "Payment" ("status", "createdAt");
