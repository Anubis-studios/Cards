import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./prisma", () => ({
  prisma: {
    $queryRaw: vi.fn(),
    authRateLimits: { deleteMany: vi.fn() },
  },
}));

import { consumeAuthRateLimit } from "./auth-rate-limit";
import { prisma } from "./prisma";

const queryMock = prisma.$queryRaw as unknown as ReturnType<typeof vi.fn>;

describe("authentication rate limits", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = "test-only-auth-secret-with-at-least-32-characters";
    vi.clearAllMocks();
    queryMock.mockResolvedValue([{ count: 1, window_start: new Date() }]);
  });

  it("allows attempts while the atomic counter is within the configured limit", async () => {
    const result = await consumeAuthRateLimit("login", "buyer@example.test", 10, 15 * 60);
    expect(result.allowed).toBe(true);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("blocks attempts after the configured limit and returns a retry delay", async () => {
    queryMock.mockResolvedValue([{ count: 11, window_start: new Date() }]);
    const result = await consumeAuthRateLimit("login", "buyer@example.test", 10, 15 * 60);
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });
});
