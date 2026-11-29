import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { assertSameOrigin } from "@/lib/auth";
import { getNeonAuth } from "@/lib/auth/server";

export async function GET(request: Request) {
  return getNeonAuth().handler().GET(request);
}

export async function POST(request: Request) {
  const path = new URL(request.url).pathname;
  const isSignIn = path.endsWith("/sign-in/email");
  const isSignUp = path.endsWith("/sign-up/email");

  if (isSignIn || isSignUp) {
    if (!assertSameOrigin(request)) {
      return Response.json({ error: "Invalid request origin" }, { status: 403 });
    }
    const body = await request.clone().json().catch(() => null) as { email?: unknown } | null;
    if (typeof body?.email === "string") {
      try {
        const rateLimit = await consumeAuthRateLimit(
          isSignIn ? "login" : "register",
          body.email.trim().toLowerCase(),
          isSignIn ? 10 : 3,
          isSignIn ? 15 * 60 : 60 * 60,
        );
        if (!rateLimit.allowed) {
          return Response.json(
            { error: "Too many authentication attempts. Please try again later." },
            { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
          );
        }
      } catch {
        return Response.json({ error: "Authentication is temporarily unavailable." }, { status: 503 });
      }
    }
  }

  return getNeonAuth().handler().POST(request);
}

export async function PUT(request: Request) {
  return getNeonAuth().handler().PUT(request);
}

export async function PATCH(request: Request) {
  return getNeonAuth().handler().PATCH(request);
}

export async function DELETE(request: Request) {
  return getNeonAuth().handler().DELETE(request);
}
