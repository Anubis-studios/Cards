import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: vi.fn(function (this: object, options: unknown) {
    Object.assign(this, { options });
  }),
}));

const envKeys = [
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_BUCKET",
  "S3_PUBLIC_BASE_URL",
  "S3_REGION",
] as const;
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

describe("Neon S3-compatible object storage", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const key of envKeys) delete process.env[key];
  });

  afterEach(() => {
    for (const key of envKeys) {
      const value = originalEnv[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("fails closed when required storage configuration is absent", async () => {
    const { getStorage } = await import("./storage");
    expect(() => getStorage()).toThrow("Object storage is not configured");
  });

  it("uses path-style addressing and compatible presigned PUT checksums", async () => {
    process.env.S3_ENDPOINT = "https://branch.storage.c-10.eu-central-1.aws.neon.tech";
    process.env.S3_ACCESS_KEY_ID = "storage-access-key";
    process.env.S3_SECRET_ACCESS_KEY = "storage-secret";
    process.env.S3_BUCKET = "cards-marketplace-images";
    process.env.S3_PUBLIC_BASE_URL = "https://branch.storage.c-10.eu-central-1.aws.neon.tech/cards-marketplace-images";
    process.env.S3_REGION = "eu-central-1";

    const sdk = await import("@aws-sdk/client-s3");
    const { getStorage } = await import("./storage");
    const storage = getStorage();

    expect(sdk.S3Client).toHaveBeenCalledWith({
      region: "eu-central-1",
      endpoint: process.env.S3_ENDPOINT,
      credentials: {
        accessKeyId: "storage-access-key",
        secretAccessKey: "storage-secret",
      },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
    expect(storage.bucket).toBe("cards-marketplace-images");
    expect(storage.publicBase).toBe(process.env.S3_PUBLIC_BASE_URL);
  });

  it("defaults the S3 region only when one is not supplied", async () => {
    process.env.S3_ENDPOINT = "https://branch.storage.example.test";
    process.env.S3_ACCESS_KEY_ID = "storage-access-key";
    process.env.S3_SECRET_ACCESS_KEY = "storage-secret";
    process.env.S3_BUCKET = "cards-marketplace-images";
    process.env.S3_PUBLIC_BASE_URL = "https://branch.storage.example.test/cards-marketplace-images";

    const sdk = await import("@aws-sdk/client-s3");
    const { getStorage } = await import("./storage");
    getStorage();

    expect(sdk.S3Client).toHaveBeenCalledWith(expect.objectContaining({ region: "auto", forcePathStyle: true }));
  });
});
