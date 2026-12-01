import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@aws-sdk/client-s3", () => ({
  PutObjectCommand: vi.fn(function (this: { input: unknown }, input: unknown) {
    this.input = input;
  }),
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: vi.fn().mockResolvedValue("https://storage.example.test/presigned-upload"),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    suppliers: { findUnique: vi.fn() },
    supplierOffers: { findFirst: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(() => true),
  getSession: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({ getStorage: vi.fn() }));

import { POST } from "./route";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";
import { getStorage } from "@/lib/storage";

const db = prisma as unknown as {
  suppliers: { findUnique: ReturnType<typeof vi.fn> };
  supplierOffers: { findFirst: ReturnType<typeof vi.fn> };
};
const sameOrigin = vi.mocked(assertSameOrigin);
const session = vi.mocked(getSession);
const storage = vi.mocked(getStorage);

function uploadRequest(body: unknown) {
  return new Request("http://localhost/api/supplier/inventory/photo", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify(body),
  });
}

const validBody = {
  offerId: "offer-a",
  contentType: "image/jpeg",
  size: 1024,
};

describe("supplier image upload URL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sameOrigin.mockReturnValue(true);
    session.mockResolvedValue({ id: "supplier-user-a", role: "SUPPLIER" } as never);
    db.suppliers.findUnique.mockResolvedValue({ id: "supplier-a" });
    db.supplierOffers.findFirst.mockResolvedValue({ id: "offer-a", supplier_id: "supplier-a" });
    storage.mockReturnValue({
      client: {},
      bucket: "cards-marketplace-images",
      publicBase: "https://storage.example.test/cards-marketplace-images",
    } as never);
    vi.mocked(getSignedUrl).mockResolvedValue("https://storage.example.test/presigned-upload");
  });

  it("creates a short-lived presigned URL scoped to the supplier's own offer", async () => {
    const response = await POST(uploadRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      uploadUrl: "https://storage.example.test/presigned-upload",
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      expiresInSeconds: 300,
    });
    expect(body.publicUrl).toMatch(/^https:\/\/storage\.example\.test\/cards-marketplace-images\/suppliers\/supplier-a\/offers\/offer-a\/[0-9a-f-]{36}\.jpg$/i);
    expect(db.suppliers.findUnique).toHaveBeenCalledWith({ where: { user_id: "supplier-user-a" } });
    expect(db.supplierOffers.findFirst).toHaveBeenCalledWith({
      where: { id: "offer-a", supplier_id: "supplier-a" },
    });
    expect(vi.mocked(PutObjectCommand)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getSignedUrl)).toHaveBeenCalledWith(
      {},
      expect.any(PutObjectCommand),
      { expiresIn: 300 },
    );
    const commandInput = vi.mocked(PutObjectCommand).mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(commandInput).toMatchObject({
      Bucket: "cards-marketplace-images",
      ContentType: "image/jpeg",
      ContentLength: 1024,
    });
    expect(commandInput.Key).toMatch(/^suppliers\/supplier-a\/offers\/offer-a\/[0-9a-f-]{36}\.jpg$/i);
  });

  it("rejects callers without a supplier session", async () => {
    session.mockResolvedValue(null as never);

    const response = await POST(uploadRequest(validBody));

    expect(response.status).toBe(403);
    expect(db.suppliers.findUnique).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
  });

  it("rejects a supplier who does not own the requested offer", async () => {
    db.supplierOffers.findFirst.mockResolvedValue(null);

    const response = await POST(uploadRequest(validBody));

    expect(response.status).toBe(404);
    expect(storage).not.toHaveBeenCalled();
  });

  it("rejects unsupported image types and files larger than 8 MB", async () => {
    const unsupported = await POST(uploadRequest({ ...validBody, contentType: "image/gif" }));
    const oversized = await POST(uploadRequest({ ...validBody, size: 8 * 1024 * 1024 + 1 }));

    expect(unsupported.status).toBe(400);
    expect(oversized.status).toBe(400);
    expect(storage).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests before checking the supplier", async () => {
    sameOrigin.mockReturnValue(false);

    const response = await POST(uploadRequest(validBody));

    expect(response.status).toBe(403);
    expect(session).not.toHaveBeenCalled();
    expect(db.suppliers.findUnique).not.toHaveBeenCalled();
  });

  it("fails closed when object storage is not configured", async () => {
    storage.mockImplementation(() => {
      throw new Error("missing storage config");
    });

    const response = await POST(uploadRequest(validBody));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "missing storage config" });
  });
});
