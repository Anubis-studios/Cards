-- Persistent fixed-window counters for authentication abuse protection.
-- Keys are AUTH_SECRET-keyed HMAC-SHA-256 digests; raw identifiers are not stored.
CREATE TABLE "AuthRateLimits" (
    "key" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "AuthRateLimits_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "AuthRateLimits_window_start_idx"
ON "AuthRateLimits"("window_start");
