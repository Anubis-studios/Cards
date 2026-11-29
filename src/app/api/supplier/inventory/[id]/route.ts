import { UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";

const schema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  supplierPricePence: z.number().int().positive().max(10_000_000).optional(),
  stockQuantity: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data || {}).length === 0) return NextResponse.json({ error: "Provide valid inventory changes." }, { status: 400 });
  const { id } = await context.params;
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });
  const offer = await prisma.supplierOffers.findFirst({ where: { id, supplier_id: supplier.id } });
  if (!offer) return NextResponse.json({ error: "Inventory item not found" }, { status: 404 });
  const changes = parsed.data;
  const updated = await prisma.supplierOffers.update({
    where: { id },
    data: {
      ...(changes.title !== undefined ? { title: changes.title } : {}),
      ...(changes.supplierPricePence !== undefined ? { supplier_price_pence: changes.supplierPricePence, buyer_price_pence: Math.round(changes.supplierPricePence * 1.13) } : {}),
      ...(changes.stockQuantity !== undefined ? { stock_quantity: changes.stockQuantity } : {}),
      ...(changes.isActive !== undefined ? { is_active: changes.isActive && supplier.is_active && supplier.onboarding_status === "ACTIVE" } : {}),
    },
  });
  return NextResponse.json({ offer: updated });
}
