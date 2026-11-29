import { ProductType, TCGGame } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const games = Object.values(TCGGame);
const types = Object.values(ProductType);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = Math.max(1, Math.min(1000, Number(url.searchParams.get("page") || 1)));
  const pageSize = Math.max(1, Math.min(48, Number(url.searchParams.get("limit") || 24)));
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const game = url.searchParams.get("game");
  const type = url.searchParams.get("type");
  const min = url.searchParams.get("minPrice");
  const max = url.searchParams.get("maxPrice");

  if (game && !games.includes(game as TCGGame)) return NextResponse.json({ error: "Invalid game filter" }, { status: 400 });
  if (type && !types.includes(type as ProductType)) return NextResponse.json({ error: "Invalid product type filter" }, { status: 400 });

  const where = {
    is_active: true,
    stock_quantity: { gt: 0 },
    supplier: { is_active: true, onboarding_status: "ACTIVE" as const },
    ...(game ? { master_card: { tcg_game: game as TCGGame } } : {}),
    ...(type ? { product_type: type as ProductType } : {}),
    ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
    ...(min || max ? { buyer_price_pence: { ...(min && Number.isFinite(Number(min)) ? { gte: Math.max(0, Number(min)) } : {}), ...(max && Number.isFinite(Number(max)) ? { lte: Math.max(0, Number(max)) } : {}) } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.supplierOffers.findMany({
      where,
      select: { id: true, title: true, product_type: true, buyer_price_pence: true, stock_quantity: true, condition: true, finish: true, language: true, grading_company: true, grade_score: true, custom_photos: true, master_card: { select: { tcg_game: true, set_code: true, card_number: true } }, supplier: { select: { business_name: true, slug: true } } },
      orderBy: { created_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.supplierOffers.count({ where }),
  ]);
  return NextResponse.json({ items, page, pageSize, total, pages: Math.ceil(total / pageSize) });
}
