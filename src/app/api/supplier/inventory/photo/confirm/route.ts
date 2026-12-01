import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, assertSameOrigin } from "@/lib/auth";
import { getStorage } from "@/lib/storage";
import { detectImageMime } from "@/lib/image-validation";

export const runtime = "nodejs";

const schema = z.object({ offerId: z.string().min(1), publicUrl: z.string().url() });
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

async function deleteUnverifiedObject(storage: ReturnType<typeof getStorage>, key: string) {
  try {
    await storage.client.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key: key }));
  } catch {
    // Cleanup is best-effort; the confirmation request must still fail closed.
  }
}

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
  try {
    storage = getStorage();
  } catch {
    return NextResponse.json({ error: "Object storage is not configured." }, { status: 503 });
  }

  let key: string;
  try {
    const publicBase = new URL(storage.publicBase);
    const imageUrl = new URL(parsed.data.publicUrl);
    const basePath = publicBase.pathname.replace(/\/+$/, "");
    const keyPrefix = `suppliers/${supplier.id}/offers/${offer.id}/`;
    const expectedPathPrefix = `${basePath}/${keyPrefix}`;

    if (
      !["https:", "http:"].includes(publicBase.protocol) ||
      imageUrl.origin !== publicBase.origin ||
      !imageUrl.pathname.startsWith(expectedPathPrefix) ||
      imageUrl.search ||
      imageUrl.hash
    ) {
      return NextResponse.json({ error: "Image URL does not belong to this supplier and inventory item." }, { status: 400 });
    }

    key = decodeURIComponent(imageUrl.pathname.slice(basePath.length + 1));
    if (!new RegExp(`^suppliers/${supplier.id}/offers/${offer.id}/[0-9a-f-]{36}\\.(jpg|png|webp)$`, "i").test(key)) {
      return NextResponse.json({ error: "Invalid image object key." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid image URL." }, { status: 400 });
  }

  try {
    const head = await storage.client.send(new HeadObjectCommand({ Bucket: storage.bucket, Key: key }));
    if (!Number.isSafeInteger(head.ContentLength) || !head.ContentLength || head.ContentLength > MAX_IMAGE_BYTES) {
      await deleteUnverifiedObject(storage, key);
      return NextResponse.json({ error: "Image must be no larger than 8 MB." }, { status: 400 });
    }

    const sample = await storage.client.send(new GetObjectCommand({
      Bucket: storage.bucket,
      Key: key,
      Range: "bytes=0-15",
    }));
    const bytes = await sample.Body?.transformToByteArray();
    const detectedMime = bytes ? detectImageMime(bytes) : null;
    const declaredMime = head.ContentType;
    const expectedExtension = detectedMime === "image/jpeg" ? "jpg" : detectedMime === "image/png" ? "png" : detectedMime === "image/webp" ? "webp" : null;

    if (
      !detectedMime ||
      declaredMime !== detectedMime ||
      !expectedExtension ||
      !key.toLowerCase().endsWith(`.${expectedExtension}`)
    ) {
      await deleteUnverifiedObject(storage, key);
      return NextResponse.json({ error: "Uploaded file is not a valid JPEG, PNG or WebP image." }, { status: 400 });
    }
  } catch {
    await deleteUnverifiedObject(storage, key);
    return NextResponse.json({ error: "Uploaded image could not be verified in storage." }, { status: 400 });
  }

  const photos = Array.isArray(offer.custom_photos) ? offer.custom_photos.filter((value): value is string => typeof value === "string") : [];
  if (!photos.includes(parsed.data.publicUrl)) {
    await prisma.supplierOffers.update({ where: { id: offer.id }, data: { custom_photos: [...photos, parsed.data.publicUrl] } });
  }
  return NextResponse.json({ success: true, photos: photos.includes(parsed.data.publicUrl) ? photos : [...photos, parsed.data.publicUrl] });
}
