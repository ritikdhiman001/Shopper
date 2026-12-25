-- The kinds of activity surfaced in the admin notification centre.
CREATE TYPE "NotificationType" AS ENUM ('NEW_ORDER', 'PAYMENT_FAILED', 'NEW_REVIEW', 'NEW_CUSTOMER');

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "data" JSONB,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- A source event may only ever produce one notification, so webhook
-- redeliveries and retried checkouts cannot create duplicates.
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");

-- The bell and history page read unread notifications newest first.
CREATE INDEX "Notification_isRead_createdAt_idx" ON "Notification"("isRead", "createdAt");

-- History is ordered by recency.
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- History can be filtered by type.
CREATE INDEX "Notification_type_createdAt_idx" ON "Notification"("type", "createdAt");
