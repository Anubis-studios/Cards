import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, assertSameOrigin } from "@/lib/auth";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";

const schema = z.object({
  offerId: z.string().min(1),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z.number().int().positive().max(8 * 1024 * 1024),
});

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Image must be JPEG, PNG or WebP and no larger than 8 MB." }, { status: 400 });
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });
  const offer = await prisma.supplierOffers.findFirst({ where: { id: parsed.data.offerId, supplier_id: supplier.id } });
  if (!offer) return NextResponse.json({ error: "Inventory item not found" }, { status: 404 });

  let storage;
  try { storage = getStorage(); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Storage unavailable" }, { status: 503 }); }
  const extension = parsed.data.contentType === "image/jpeg" ? "jpg" : parsed.data.contentType === "image/png" ? "png" : "webp";
  const key = `suppliers/${supplier.id}/offers/${offer.id}/${randomUUID()}.${extension}`;
  const command = new PutObjectCommand({ Bucket: storage.bucket, Key: key, ContentType: parsed.data.contentType, ContentLength: parsed.data.size });
  const uploadUrl = await getSignedUrl(storage.client, command, { expiresIn: 300 });
  const publicUrl = `${storage.publicBase}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const photos = Array.isArray(offer.custom_photos) ? offer.custom_photos.filter((value): value is string => typeof value === "string") : [];
  await prisma.supplierOffers.update({ where: { id: offer.id }, data: { custom_photos: [...photos, publicUrl] } });
  return NextResponse.json({ uploadUrl, publicUrl, method: "PUT", headers: { "Content-Type": parsed.data.contentType }, expiresInSeconds: 300 });
}
