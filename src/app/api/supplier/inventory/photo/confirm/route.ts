import { UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, assertSameOrigin } from "@/lib/auth";
import { getStorage } from "@/lib/storage";

const schema = z.object({ offerId: z.string().min(1), publicUrl: z.string().url() });

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid image reference" }, { status: 400 });
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });
  const offer = await prisma.supplierOffers.findFirst({ where: { id: parsed.data.offerId, supplier_id: supplier.id } });
  if (!offer) return NextResponse.json({ error: "Inventory item not found" }, { status: 404 });
  let storage;
  try { storage = getStorage(); } catch { return NextResponse.json({ error: "Object storage is not configured." }, { status: 503 }); }
  const url = new URL(parsed.data.publicUrl);
  const prefix = `${storage.publicBase}/suppliers/${supplier.id}/offers/${offer.id}/`;
  if (!parsed.data.publicUrl.startsWith(prefix) || !["https:", "http:"].includes(url.protocol)) {
    return NextResponse.json({ error: "Image URL does not belong to this supplier and inventory item." }, { status: 400 });
  }
  const photos = Array.isArray(offer.custom_photos) ? offer.custom_photos.filter((value): value is string => typeof value === "string") : [];
  if (!photos.includes(parsed.data.publicUrl)) {
    await prisma.supplierOffers.update({ where: { id: offer.id }, data: { custom_photos: [...photos, parsed.data.publicUrl] } });
  }
  return NextResponse.json({ success: true, photos: [...photos, parsed.data.publicUrl] });
}
