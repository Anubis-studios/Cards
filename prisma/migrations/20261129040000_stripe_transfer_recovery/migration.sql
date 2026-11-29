-- Durable retry metadata for supplier transfer settlement.
ALTER TABLE "SupplierTransfers"
  ADD COLUMN "transfer_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "transfer_next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "transfer_locked_until" TIMESTAMP(3),
  ADD COLUMN "transfer_last_error" TEXT;
CREATE INDEX "SupplierTransfers_status_transfer_next_attempt_at_idx"
  ON "SupplierTransfers"("status", "transfer_next_attempt_at");
