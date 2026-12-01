import { DeleteObjectCommand, GetObjectCommand, PutBucketCorsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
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
  let appOrigin: string;
  try {
    storage = getStorage();
    const configuredOrigin = process.env.APP_URL;
    if (!configuredOrigin) throw new Error("APP_URL is not configured");
    const parsedOrigin = new URL(configuredOrigin);
    if (parsedOrigin.protocol !== "https:") throw new Error("Staging app origin must use HTTPS");
    appOrigin = parsedOrigin.origin;
  } catch {
    return NextResponse.json({ error: "Object storage or staging origin is not configured." }, { status: 503 });
  }

  const key = `internal-smoke/${randomUUID()}.txt`;
  const payload = `cards-marketplace-storage-smoke:${Date.now()}`;
  const publicUrl = `${storage.publicBase}/${key}`;
  let uploaded = false;

  try {
    await storage.client.send(new PutBucketCorsCommand({
      Bucket: storage.bucket,
      CORSConfiguration: {
        CORSRules: [{
          AllowedHeaders: ["content-type"],
          AllowedMethods: ["PUT", "GET", "HEAD"],
          AllowedOrigins: [appOrigin],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3600,
        }],
      },
    }));

    const preflight = await fetch(publicUrl, {
      method: "OPTIONS",
      headers: {
        Origin: appOrigin,
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    const allowedMethods = preflight.headers.get("access-control-allow-methods") ?? "";
    if (!preflight.ok || preflight.headers.get("access-control-allow-origin") !== appOrigin || !allowedMethods.split(",").map((value) => value.trim()).includes("PUT")) {
      throw new Error("Object storage CORS preflight verification failed");
    }

    const uploadUrl = await getSignedUrl(storage.client, new PutObjectCommand({
      Bucket: storage.bucket,
      Key: key,
      ContentType: "text/plain",
      CacheControl: "no-store",
    }), { expiresIn: 300 });

    // Mark for cleanup before sending: a successful upload may have completed
    // even if the client loses the HTTP response.
    uploaded = true;
    const upload = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "text/plain", Origin: appOrigin },
      body: payload,
    });
    if (!upload.ok) throw new Error("Presigned browser-style upload failed");

    const result = await storage.client.send(new GetObjectCommand({
      Bucket: storage.bucket,
      Key: key,
    }));
    const authenticatedBody = await result.Body?.transformToString();
    if (authenticatedBody !== payload) throw new Error("Authenticated object read-after-write verification failed");

    const publicRead = await fetch(publicUrl, { headers: { Origin: appOrigin } });
    const publicBody = await publicRead.text();
    if (!publicRead.ok || publicBody !== payload || publicRead.headers.get("access-control-allow-origin") !== appOrigin) {
      throw new Error("Public image URL read or CORS verification failed");
    }

    await storage.client.send(new DeleteObjectCommand({
      Bucket: storage.bucket,
      Key: key,
    }));
    uploaded = false;

    return NextResponse.json({
      success: true,
      operations: ["configure-cors", "preflight", "presigned-put", "authenticated-get", "public-get", "delete"],
    });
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
