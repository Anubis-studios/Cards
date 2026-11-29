import { CardCondition, GradingCompany, ProductType, UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculateBuyerPricePence } from "@/lib/money";
import { assertSameOrigin, getSession } from "@/lib/auth";

const schema = z.object({
  title: z.string().trim().min(2).max(180),
  productType: z.nativeEnum(ProductType),
  supplierPricePence: z.number().int().positive().max(10_000_000),
  stockQuantity: z.number().int().min(0).max(100_000),
  condition: z.nativeEnum(CardCondition).optional(),
  finish: z.string().trim().max(40).optional(),
  language: z.string().trim().max(8).default("EN"),
  gradingCompany: z.nativeEnum(GradingCompany).optional(),
  gradeScore: z.string().trim().max(20).optional(),
  certNumber: z.string().trim().max(80).optional(),
  masterCardId: z.string().optional(),
});

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id }, select: { id: true } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });
  const items = await prisma.supplierOffers.findMany({ where: { supplier_id: supplier.id }, orderBy: { updated_at: "desc" } });
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid inventory details", details: parsed.error.flatten() }, { status: 400 });
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });

  const d = parsed.data;
  const buyerPrice = calculateBuyerPricePence(d.supplierPricePence);
  const offer = await prisma.supplierOffers.create({
    data: {
      supplier_id: supplier.id,
      master_card_id: d.masterCardId || null,
      product_type: d.productType,
      title: d.title,
      supplier_price_pence: d.supplierPricePence,
      buyer_price_pence: buyerPrice,
      stock_quantity: d.stockQuantity,
      is_active: supplier.is_active && supplier.onboarding_status === "ACTIVE",
      condition: d.condition,
      finish: d.finish,
      language: d.language,
      grading_company: d.gradingCompany,
      grade_score: d.gradeScore,
      cert_number: d.certNumber,
    },
  });
  return NextResponse.json({ offer }, { status: 201 });
}
