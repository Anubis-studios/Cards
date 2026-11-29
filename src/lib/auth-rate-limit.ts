import { createHmac } from "node:crypto";
import { prisma } from "./prisma";

type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

let requestsSinceCleanup = 0;

/**
 * A database-backed fixed-window limiter. The upsert is atomic across
 * application instances, unlike an in-memory Map on serverless hosting.
 * Only a keyed HMAC digest is stored; raw email addresses are never persisted.
 */
export async function consumeAuthRateLimit(
  scope: "login" | "register",
  identifier: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const normalized = identifier.trim().toLowerCase();
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be configured before authentication rate limiting.");
  const key = createHmac("sha256", secret)
    .update(`cards-auth:${scope}:${normalized}`)
    .digest("hex");

  const rows = await prisma.$queryRaw<Array<{ count: number; window_start: Date }>>`
    INSERT INTO "AuthRateLimits" ("key", "window_start", "count")
    VALUES (${key}, NOW(), 1)
    ON CONFLICT ("key") DO UPDATE
    SET
      "window_start" = CASE
        WHEN "AuthRateLimits"."window_start" <= NOW() - (${windowSeconds} * INTERVAL '1 second')
        THEN NOW()
        ELSE "AuthRateLimits"."window_start"
      END,
      "count" = CASE
        WHEN "AuthRateLimits"."window_start" <= NOW() - (${windowSeconds} * INTERVAL '1 second')
        THEN 1
        ELSE "AuthRateLimits"."count" + 1
      END
    RETURNING "count", "window_start"
  `;

  requestsSinceCleanup += 1;
  if (requestsSinceCleanup >= 100) {
    requestsSinceCleanup = 0;
    await prisma.authRateLimits.deleteMany({
      where: { window_start: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });
  }

  const row = rows[0];
  if (!row) throw new Error("Auth rate limit storage returned no result.");
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((row.window_start.getTime() + windowSeconds * 1000 - Date.now()) / 1000),
  );

  return { allowed: row.count <= limit, retryAfterSeconds };
}
