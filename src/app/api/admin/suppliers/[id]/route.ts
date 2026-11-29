import { SupplierOnboardingStatus, UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";

const schema = z.object({
  action: z.enum(["APPROVE", "REJECT", "DISABLE", "ENABLE", "HOLD_PAYOUTS", "RELEASE_PAYOUTS"]),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid supplier action" }, { status: 400 });

  const action = parsed.data.action;
  const data = action === "APPROVE"
    ? { onboarding_status: SupplierOnboardingStatus.ACTIVE, is_active: true }
    : action === "REJECT"
      ? { onboarding_status: SupplierOnboardingStatus.REJECTED, is_active: false }
      : action === "DISABLE"
        ? { onboarding_status: SupplierOnboardingStatus.DISABLED, is_active: false }
        : action === "ENABLE"
          ? { onboarding_status: SupplierOnboardingStatus.ACTIVE, is_active: true }
          : { payout_hold: action === "HOLD_PAYOUTS" };
  const supplier = await prisma.suppliers.update({ where: { id }, data });
  if (action === "APPROVE" || action === "ENABLE") {
    await prisma.supplierOffers.updateMany({ where: { supplier_id: id }, data: { is_active: true } });
  }
  if (action === "REJECT" || action === "DISABLE") {
    await prisma.supplierOffers.updateMany({ where: { supplier_id: id }, data: { is_active: false } });
  }
  return NextResponse.json({ supplier });
}
