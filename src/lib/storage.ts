import { S3Client } from "@aws-sdk/client-s3";

let client: S3Client | null = null;

export function getStorage() {
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey || !process.env.S3_BUCKET || !process.env.S3_PUBLIC_BASE_URL) {
    throw new Error("Object storage is not configured. Set the S3_* environment variables.");
  }
  if (!client) {
    client = new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }
  return { client, bucket: process.env.S3_BUCKET, publicBase: process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, "") };
}
