import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { assertSameOrigin } from "@/lib/auth";
import { getNeonAuth } from "@/lib/auth/server";

type NeonAuthHandler = ReturnType<ReturnType<typeof getNeonAuth>["handler"]>;
type NeonAuthRouteContext = Parameters<NeonAuthHandler["GET"]>[1];

export async function GET(request: Request, context: NeonAuthRouteContext) {
  return getNeonAuth().handler().GET(request, context);
}

export async function POST(request: Request, context: NeonAuthRouteContext) {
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

  return getNeonAuth().handler().POST(request, context);
}

export async function PUT(request: Request, context: NeonAuthRouteContext) {
  return getNeonAuth().handler().PUT(request, context);
}

export async function PATCH(request: Request, context: NeonAuthRouteContext) {
  return getNeonAuth().handler().PATCH(request, context);
}

export async function DELETE(request: Request, context: NeonAuthRouteContext) {
  return getNeonAuth().handler().DELETE(request, context);
}
