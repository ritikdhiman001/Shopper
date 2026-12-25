-- One row per Razorpay checkout attempt.
--
-- Razorpay refuses to reuse a closed order id, so every attempt at paying
-- the same basket needs its own provider order. These rows keep the link
-- between a provider order and the local payment, so a webhook for any
-- attempt - even an older one - still settles the right payment.
CREATE TABLE "PaymentAttempt" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "attemptKey" TEXT NOT NULL,
    "razorpayOrderId" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);

-- The client generated attempt key makes the create request idempotent.
CREATE UNIQUE INDEX "PaymentAttempt_attemptKey_key" ON "PaymentAttempt"("attemptKey");
-- A provider order belongs to exactly one attempt.
CREATE UNIQUE INDEX "PaymentAttempt_razorpayOrderId_key" ON "PaymentAttempt"("razorpayOrderId");
CREATE INDEX "PaymentAttempt_paymentId_idx" ON "PaymentAttempt"("paymentId");

-- The provider order id now lives on the attempt, not on the payment.
DROP INDEX "Payment_razorpayOrderId_key";
ALTER TABLE "Payment" DROP COLUMN "razorpayOrderId";
