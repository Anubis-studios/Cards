import { hash } from "bcryptjs";
import { UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, createSession } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide a valid email and a password of at least 12 characters." }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const rateLimit = await consumeAuthRateLimit("register", email, 3, 60 * 60);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many account creation attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }
  const existing = await prisma.users.findUnique({ where: { email }, select: { id: true } });
  if (existing) return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });

  const user = await prisma.users.create({
    data: { email, password_hash: await hash(parsed.data.password, 12), role: UserRole.BUYER },
    select: { id: true, email: true, role: true },
  });
  await createSession(user);
  return NextResponse.json({ user }, { status: 201 });
}
