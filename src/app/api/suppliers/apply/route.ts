import { UserRole, SupplierOnboardingStatus } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, createSession, getSession } from "@/lib/auth";

const schema = z.object({
  businessName: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
});

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (session.role !== UserRole.BUYER) return NextResponse.json({ error: "Only buyer accounts can apply to become suppliers." }, { status: 409 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid business name and URL slug." }, { status: 400 });
  const duplicate = await prisma.suppliers.findFirst({ where: { OR: [{ slug: parsed.data.slug }, { user_id: session.id }] } });
  if (duplicate) return NextResponse.json({ error: "A supplier application or business URL already exists." }, { status: 409 });

  const supplier = await prisma.$transaction(async (tx) => {
    await tx.users.update({ where: { id: session.id }, data: { role: UserRole.SUPPLIER } });
    return tx.suppliers.create({
      data: {
        user_id: session.id,
        business_name: parsed.data.businessName,
        slug: parsed.data.slug,
        onboarding_status: SupplierOnboardingStatus.PENDING,
        is_active: false,
      },
    });
  });
  await createSession({ id: session.id, email: session.email, role: UserRole.SUPPLIER });
  return NextResponse.json({ supplier }, { status: 201 });
}
