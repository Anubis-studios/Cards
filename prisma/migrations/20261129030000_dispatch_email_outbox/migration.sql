-- Durable, retryable buyer dispatch notifications.
CREATE TABLE "DispatchEmailOutbox" (
  "id" TEXT NOT NULL,
  "fulfilment_order_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "locked_until" TIMESTAMP(3),
  "last_error" TEXT,
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DispatchEmailOutbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DispatchEmailOutbox_fulfilment_order_id_key" ON "DispatchEmailOutbox"("fulfilment_order_id");
CREATE INDEX "DispatchEmailOutbox_status_next_attempt_at_idx" ON "DispatchEmailOutbox"("status", "next_attempt_at");
ALTER TABLE "DispatchEmailOutbox" ADD CONSTRAINT "DispatchEmailOutbox_fulfilment_order_id_fkey"
  FOREIGN KEY ("fulfilment_order_id") REFERENCES "FulfilmentOrders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
