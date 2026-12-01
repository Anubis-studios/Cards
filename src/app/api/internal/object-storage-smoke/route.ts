import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import { isTrustedGitHubActionsRequest } from "@/lib/github-actions-auth";

export const runtime = "nodejs";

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

  const key = `internal-smoke/${randomUUID()}.txt`;
  const payload = `cards-marketplace-storage-smoke:${Date.now()}`;
  let uploaded = false;

  try {
    await storage.client.send(new PutObjectCommand({
      Bucket: storage.bucket,
      Key: key,
      Body: payload,
      ContentType: "text/plain",
      CacheControl: "no-store",
    }));
    uploaded = true;

    const result = await storage.client.send(new GetObjectCommand({
      Bucket: storage.bucket,
      Key: key,
    }));
    const actual = await result.Body?.transformToString();
    if (actual !== payload) throw new Error("Object storage read-after-write verification failed");

    await storage.client.send(new DeleteObjectCommand({
      Bucket: storage.bucket,
      Key: key,
    }));
    uploaded = false;

    return NextResponse.json({ success: true, operations: ["put", "get", "delete"] });
  } catch {
    console.error("Staging object storage smoke test failed");
    return NextResponse.json({ error: "Object storage smoke test failed." }, { status: 502 });
  } finally {
    if (uploaded) {
      await storage.client.send(new DeleteObjectCommand({
        Bucket: storage.bucket,
        Key: key,
      })).catch(() => undefined);
    }
  }
}
