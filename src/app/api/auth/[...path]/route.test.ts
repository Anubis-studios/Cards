import { beforeEach, describe, expect, it, vi } from "vitest";

const { postHandler } = vi.hoisted(() => ({ postHandler: vi.fn() }));

vi.mock("@/lib/auth-rate-limit", () => ({
  consumeAuthRateLimit: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: (request: Request) => {
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || !host) return false;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  },
}));

vi.mock("@/lib/auth/server", () => ({
  getNeonAuth: vi.fn(() => ({
    handler: () => ({ POST: postHandler }),
  })),
}));

import { POST } from "./route";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { getNeonAuth } from "@/lib/auth/server";

function authRequest(path: string, email = " Buyer@Example.Test ", origin = "http://localhost") {
  return new Request(`http://localhost/api/auth/${path}`, {
    method: "POST",
    headers: { origin, host: "localhost", "content-type": "application/json" },
    body: JSON.stringify({ email, password: "test-password" }),
  });
}

describe("Neon Auth proxy security guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(consumeAuthRateLimit).mockResolvedValue({
      allowed: true,
      retryAfterSeconds: 60,
    });
    postHandler.mockResolvedValue(Response.json({ ok: true }));
  });

  it("rejects cross-origin sign-up before rate limiting or forwarding credentials", async () => {
    const request = authRequest("sign-up/email", "buyer@example.test", "https://attacker.example");

    const response = await POST(request, {} as never);

    expect(response.status).toBe(403);
    expect(consumeAuthRateLimit).not.toHaveBeenCalled();
    expect(getNeonAuth).not.toHaveBeenCalled();
    expect(postHandler).not.toHaveBeenCalled();
  });

  it("rate-limits sign-in by normalized email and does not forward blocked attempts", async () => {
    vi.mocked(consumeAuthRateLimit).mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 300,
    });

    const response = await POST(authRequest("sign-in/email"), {} as never);

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("300");
    expect(consumeAuthRateLimit).toHaveBeenCalledWith("login", "buyer@example.test", 10, 15 * 60);
    expect(postHandler).not.toHaveBeenCalled();
  });

  it("fails closed when the persistent rate limiter is unavailable", async () => {
    vi.mocked(consumeAuthRateLimit).mockRejectedValue(new Error("database unavailable"));

    const response = await POST(authRequest("sign-up/email"), {} as never);

    expect(response.status).toBe(503);
    expect(postHandler).not.toHaveBeenCalled();
  });

  it("forwards a permitted sign-up only after applying the registration limit", async () => {
    const request = authRequest("sign-up/email");

    const response = await POST(request, {} as never);

    expect(response.status).toBe(200);
    expect(consumeAuthRateLimit).toHaveBeenCalledWith("register", "buyer@example.test", 3, 60 * 60);
    expect(postHandler).toHaveBeenCalledOnce();
    expect(postHandler).toHaveBeenCalledWith(request, {});
  });
});
