import { CardCondition, GradingCompany, ProductType, TCGGame, UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculateBuyerPricePence } from "@/lib/money";
import { assertSameOrigin, getSession } from "@/lib/auth";

export const runtime = "nodejs";

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"' && quoted && source[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(field.trim()); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(field.trim()); field = "";
      if (row.some((value) => value.length)) rows.push(row);
      row = [];
    } else field += char;
  }
  if (quoted) throw new Error("CSV contains an unterminated quoted field.");
  row.push(field.trim());
  if (row.some((value) => value.length)) rows.push(row);
  return rows;
}

function gbpToPence(value: string) {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error(`Invalid GBP amount: ${value}`);
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Upload a CSV file in the file field." }, { status: 400 });
  if (file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "CSV must be 2 MB or smaller." }, { status: 413 });
  if (!file.name.toLowerCase().endsWith(".csv")) return NextResponse.json({ error: "Only CSV files are accepted." }, { status: 400 });

  let rows: string[][];
  try { rows = parseCsv(await file.text()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid CSV" }, { status: 400 }); }
  if (rows.length < 2 || rows.length > 1001) return NextResponse.json({ error: "CSV must contain a header and between 1 and 1,000 data rows." }, { status: 400 });

  const headers = rows[0].map((header) => header.toLowerCase());
  const required = ["sku", "title", "product_type", "supplier_price_gbp", "stock_quantity"];
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length) return NextResponse.json({ error: `Missing required columns: ${missing.join(", ")}` }, { status: 400 });
  const records = rows.slice(1).map((values, index) => Object.fromEntries(headers.map((header, i) => [header, values[i] ?? ""])) as Record<string, string>);

  const errors: { row: number; error: string }[] = [];
  const valid: { sku: string; title: string; type: ProductType; supplierPrice: number; stock: number; game?: TCGGame; setCode?: string; cardNumber?: string; condition?: CardCondition; finish?: string; language: string; grading?: GradingCompany; grade?: string; cert?: string }[] = [];
  records.forEach((record, rowIndex) => {
    try {
      const sku = record.sku.trim();
      const title = record.title.trim();
      const type = record.product_type.trim().toUpperCase() as ProductType;
      if (!sku || sku.length > 80) throw new Error("SKU is required and must be at most 80 characters.");
      if (!title || title.length > 180) throw new Error("Title is required and must be at most 180 characters.");
      if (!Object.values(ProductType).includes(type)) throw new Error("product_type must be SINGLE, GRADED_SLAB, SEALED or ACCESSORY.");
      const supplierPrice = gbpToPence(record.supplier_price_gbp);
      const stock = Number(record.stock_quantity);
      if (!Number.isInteger(stock) || stock < 0 || stock > 100000) throw new Error("stock_quantity must be an integer from 0 to 100000.");
      const game = record.tcg_game ? record.tcg_game.trim().toUpperCase() as TCGGame : undefined;
      if (game && !Object.values(TCGGame).includes(game)) throw new Error("Invalid tcg_game.");
      const setCode = record.set_code.trim() || undefined;
      const cardNumber = record.card_number.trim() || undefined;
      if ((type === ProductType.SINGLE || type === ProductType.GRADED_SLAB) && (!game || !setCode || !cardNumber)) throw new Error("Singles and graded slabs require tcg_game, set_code and card_number.");
      const condition = record.condition ? record.condition.trim().toUpperCase() as CardCondition : undefined;
      if (condition && !Object.values(CardCondition).includes(condition)) throw new Error("Invalid condition.");
      const grading = record.grading_company ? record.grading_company.trim().toUpperCase() as GradingCompany : undefined;
      if (grading && !Object.values(GradingCompany).includes(grading)) throw new Error("Invalid grading_company.");
      if (type === ProductType.GRADED_SLAB && (!grading || !record.grade_score)) throw new Error("Graded slabs require grading_company and grade_score.");
      valid.push({ sku, title, type, supplierPrice, stock, game, setCode, cardNumber, condition, finish: record.finish || undefined, language: record.language || "EN", grading, grade: record.grade_score || undefined, cert: record.cert_number || undefined });
    } catch (error) {
      errors.push({ row: rowIndex + 2, error: error instanceof Error ? error.message : "Invalid row" });
    }
  });
  if (errors.length) return NextResponse.json({ error: "CSV validation failed. No rows were imported.", rowErrors: errors }, { status: 400 });

  const imported = await prisma.$transaction(async (tx) => {
    let count = 0;
    for (const item of valid) {
      let masterCardId: string | null = null;
      if (item.game && item.setCode && item.cardNumber) {
        const master = await tx.masterCards.upsert({
          where: { tcg_game_set_code_card_number: { tcg_game: item.game, set_code: item.setCode, card_number: item.cardNumber } },
          update: { title: item.title },
          create: { tcg_game: item.game, set_code: item.setCode, card_number: item.cardNumber, title: item.title },
        });
        masterCardId = master.id;
      }
      await tx.supplierOffers.upsert({
        where: { supplier_id_supplier_sku: { supplier_id: supplier.id, supplier_sku: item.sku } },
        update: {
          master_card_id: masterCardId, product_type: item.type, title: item.title,
          supplier_price_pence: item.supplierPrice, buyer_price_pence: calculateBuyerPricePence(item.supplierPrice),
          stock_quantity: item.stock, condition: item.condition, finish: item.finish, language: item.language,
          grading_company: item.grading, grade_score: item.grade, cert_number: item.cert,
          is_active: supplier.is_active && supplier.onboarding_status === "ACTIVE",
        },
        create: {
          supplier_id: supplier.id, supplier_sku: item.sku, master_card_id: masterCardId,
          product_type: item.type, title: item.title, supplier_price_pence: item.supplierPrice,
          buyer_price_pence: calculateBuyerPricePence(item.supplierPrice), stock_quantity: item.stock,
          condition: item.condition, finish: item.finish, language: item.language,
          grading_company: item.grading, grade_score: item.grade, cert_number: item.cert,
          is_active: supplier.is_active && supplier.onboarding_status === "ACTIVE",
        },
      });
      count++;
    }
    return count;
  });
  return NextResponse.json({ success: true, imported, message: "Inventory imported. Buyer prices include the 13% markup." });
}
