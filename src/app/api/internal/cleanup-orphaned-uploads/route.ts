import { DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStorage } from "@/lib/storage";
import { isTrustedGitHubActionsRequest } from "@/lib/github-actions-auth";
import { finishWorkerHeartbeat, startWorkerHeartbeat } from "@/lib/worker-heartbeat";
import { findExpiredOrphanedUploads, getReferencedStorageKeys } from "@/lib/orphaned-upload-cleanup";

export const runtime = "nodejs";
const MINIMUM_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_SCAN_OBJECTS = 5000;
const DELETE_BATCH_SIZE = 100;

export async function POST(request: Request) {
  if (!await isTrustedGitHubActionsRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let storage;
  try {
    storage = getStorage();
  } catch {
    return NextResponse.json({ error: "Object storage is not configured." }, { status: 503 });
  }

  await startWorkerHeartbeat("cleanup-orphaned-uploads");
  try {
    const offers = await prisma.supplierOffers.findMany({ select: { custom_photos: true } });
    const photoValues = offers.flatMap((offer) =>
      Array.isArray(offer.custom_photos) ? offer.custom_photos : []);
    const referenced = getReferencedStorageKeys(storage.publicBase, photoValues);

    const objects: Array<{ key?: string; lastModified?: Date }> = [];
    let continuationToken: string | undefined;
    do {
      const page = await storage.client.send(new ListObjectsV2Command({
        Bucket: storage.bucket,
        Prefix: "suppliers/",
        ContinuationToken: continuationToken,
        MaxKeys: 1000,
      }));
      for (const item of page.Contents ?? []) {
        objects.push({ key: item.Key, lastModified: item.LastModified });
        if (objects.length > MAX_SCAN_OBJECTS) {
          throw new Error("Supplier image object scan exceeded the safety limit; no objects were deleted.");
        }
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);

    const cutoff = new Date(Date.now() - MINIMUM_AGE_MS);
    const keys = findExpiredOrphanedUploads(objects, referenced, cutoff, DELETE_BATCH_SIZE);
    let deleted = 0;
    for (const key of keys) {
      await storage.client.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key: key }));
      deleted += 1;
    }

    const result = { processed: objects.length, succeeded: deleted, deferred: Math.max(0, objects.filter((item) => item.key && item.lastModified && item.lastModified < cutoff).length - deleted) };
    await finishWorkerHeartbeat("cleanup-orphaned-uploads", result);
    return NextResponse.json({ success: true, scanned: objects.length, deleted, retainedReferenced: referenced.size });
  } catch {
    await finishWorkerHeartbeat("cleanup-orphaned-uploads", { processed: 0, succeeded: 0, deferred: 0 }, "FAILED").catch(() => undefined);
    return NextResponse.json({ error: "Orphaned upload cleanup failed; no completion is reported." }, { status: 500 });
  }
}
