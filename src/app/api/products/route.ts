import { ProductType, TCGGame } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const games = Object.values(TCGGame);
const types = Object.values(ProductType);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawPage = url.searchParams.get("page");
  const rawLimit = url.searchParams.get("limit");
  const page = rawPage === null ? 1 : Number(rawPage);
  const pageSize = rawLimit === null ? 24 : Number(rawLimit);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) {
    return NextResponse.json({ error: "Page must be an integer between 1 and 1000" }, { status: 400 });
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 48) {
    return NextResponse.json({ error: "Limit must be an integer between 1 and 48" }, { status: 400 });
  }
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const game = url.searchParams.get("game");
  const type = url.searchParams.get("type");
  const min = url.searchParams.get("minPrice");
  const max = url.searchParams.get("maxPrice");

  if (game && !games.includes(game as TCGGame)) return NextResponse.json({ error: "Invalid game filter" }, { status: 400 });
  if (type && !types.includes(type as ProductType)) return NextResponse.json({ error: "Invalid product type filter" }, { status: 400 });

  const minPrice = min === null ? undefined : Number(min);
  const maxPrice = max === null ? undefined : Number(max);
  if (minPrice !== undefined && (!Number.isSafeInteger(minPrice) || minPrice < 0)) {
    return NextResponse.json({ error: "minPrice must be a non-negative integer in pence" }, { status: 400 });
  }
  if (maxPrice !== undefined && (!Number.isSafeInteger(maxPrice) || maxPrice < 0)) {
    return NextResponse.json({ error: "maxPrice must be a non-negative integer in pence" }, { status: 400 });
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return NextResponse.json({ error: "minPrice cannot exceed maxPrice" }, { status: 400 });
  }

  const where = {
    is_active: true,
    stock_quantity: { gt: 0 },
    supplier: { is_active: true, onboarding_status: "ACTIVE" as const },
    ...(game ? { master_card: { tcg_game: game as TCGGame } } : {}),
    ...(type ? { product_type: type as ProductType } : {}),
    ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
    ...(minPrice !== undefined || maxPrice !== undefined ? { buyer_price_pence: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}),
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
