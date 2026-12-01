import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    suppliers: { findUnique: vi.fn() },
    supplierOffers: { findFirst: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(() => true),
  getSession: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({ getStorage: vi.fn() }));

import { POST } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getStorage } from "@/lib/storage";

const sessionMock = vi.mocked(getSession);
const storageMock = vi.mocked(getStorage);
const suppliers = prisma.suppliers as unknown as { findUnique: ReturnType<typeof vi.fn> };
const offers = prisma.supplierOffers as unknown as {
  findFirst: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
};
const send = vi.fn();

const publicUrl = "https://cdn.example.test/suppliers/supplier-a/offers/offer-a/123e4567-e89b-12d3-a456-426614174000.jpg";

function confirmRequest(url = publicUrl) {
  return new Request("http://localhost/api/supplier/inventory/photo/confirm", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({ offerId: "offer-a", publicUrl: url }),
  });
}

describe("supplier image upload confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.mockResolvedValue({ id: "supplier-user-a", role: "SUPPLIER" } as never);
    suppliers.findUnique.mockResolvedValue({ id: "supplier-a" });
    offers.findFirst.mockResolvedValue({ id: "offer-a", custom_photos: [] });
    offers.update.mockResolvedValue({});
    send.mockReset();
    send.mockResolvedValueOnce({ ContentLength: 4, ContentType: "image/jpeg" });
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) },
    });
    storageMock.mockReturnValue({
      client: { send },
      bucket: "cards-images",
      publicBase: "https://cdn.example.test",
    } as never);
  });

  it("attaches a correctly owned JPEG only after the stored bytes are verified", async () => {
    const response = await POST(confirmRequest());

    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
    expect(offers.update).toHaveBeenCalledWith({
      where: { id: "offer-a" },
      data: { custom_photos: [publicUrl] },
    });
  });

  it("rejects a URL outside the supplier's own object prefix before storage access", async () => {
    const otherSupplierUrl = publicUrl.replace("/supplier-a/", "/supplier-b/");
    const response = await POST(confirmRequest(otherSupplierUrl));

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
    expect(offers.update).not.toHaveBeenCalled();
  });

  it("rejects a file whose stored bytes do not match an allowed image signature", async () => {
    send.mockReset();
    send.mockResolvedValueOnce({ ContentLength: 4, ContentType: "image/jpeg" });
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => new Uint8Array([0x47, 0x49, 0x46, 0x38]) },
    });

    const response = await POST(confirmRequest());

    expect(response.status).toBe(400);
    expect(send).toHaveBeenCalledTimes(3);
    expect((send.mock.calls[2][0] as { constructor: { name: string } }).constructor.name).toBe("DeleteObjectCommand");
    expect(offers.update).not.toHaveBeenCalled();
  });

  it("rejects oversized objects before reading their contents", async () => {
    send.mockReset();
    send.mockResolvedValueOnce({ ContentLength: 8 * 1024 * 1024 + 1, ContentType: "image/jpeg" });

    const response = await POST(confirmRequest());

    expect(response.status).toBe(400);
    expect(send).toHaveBeenCalledTimes(2);
    expect((send.mock.calls[1][0] as { constructor: { name: string } }).constructor.name).toBe("DeleteObjectCommand");
    expect(offers.update).not.toHaveBeenCalled();
  });

  it("cleans up an object when its stored bytes cannot be read for verification", async () => {
    send.mockReset();
    send.mockResolvedValueOnce({ ContentLength: 4, ContentType: "image/jpeg" });
    send.mockRejectedValueOnce(new Error("storage read failed"));

    const response = await POST(confirmRequest());

    expect(response.status).toBe(400);
    expect(send).toHaveBeenCalledTimes(3);
    expect((send.mock.calls[2][0] as { constructor: { name: string } }).constructor.name).toBe("DeleteObjectCommand");
    expect(offers.update).not.toHaveBeenCalled();
  });
});
