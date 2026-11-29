import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    suppliers: { findUnique: vi.fn(), update: vi.fn() },
    supplierOffers: { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(() => true),
  getSession: vi.fn(),
}));

import { PATCH as patchInventory } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

const sessionMock = vi.mocked(getSession);
const suppliers = prisma.suppliers as unknown as {
  findUnique: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
};
const offers = prisma.supplierOffers as unknown as {
  findFirst: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
};

function patchRequest(body: unknown) {
  return new Request("http://localhost/api/supplier/inventory/offer-b", {
    method: "PATCH",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify(body),
  });
}

describe("supplier inventory authorization", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a buyer before reading or changing supplier inventory", async () => {
    sessionMock.mockResolvedValue({ id: "buyer-a", role: "BUYER" } as never);

    const response = await patchInventory(patchRequest({ stockQuantity: 5 }), {
      params: Promise.resolve({ id: "offer-b" }),
    });

    expect(response.status).toBe(403);
    expect(suppliers.findUnique).not.toHaveBeenCalled();
    expect(offers.update).not.toHaveBeenCalled();
  });

  it("prevents one supplier from changing another supplier's offer (BOLA)", async () => {
    sessionMock.mockResolvedValue({ id: "supplier-user-a", role: "SUPPLIER" } as never);
    suppliers.findUnique.mockResolvedValue({
      id: "supplier-a",
      is_active: true,
      onboarding_status: "ACTIVE",
    });
    offers.findFirst.mockResolvedValue(null);

    const response = await patchInventory(patchRequest({ stockQuantity: 99 }), {
      params: Promise.resolve({ id: "offer-owned-by-supplier-b" }),
    });

    expect(response.status).toBe(404);
    expect(offers.findFirst).toHaveBeenCalledWith({
      where: { id: "offer-owned-by-supplier-b", supplier_id: "supplier-a" },
    });
    expect(offers.update).not.toHaveBeenCalled();
  });

  it("allows the owning supplier to update its own offer", async () => {
    sessionMock.mockResolvedValue({ id: "supplier-user-a", role: "SUPPLIER" } as never);
    suppliers.findUnique.mockResolvedValue({
      id: "supplier-a",
      is_active: true,
      onboarding_status: "ACTIVE",
    });
    offers.findFirst.mockResolvedValue({ id: "offer-a", supplier_id: "supplier-a" });
    offers.update.mockResolvedValue({ id: "offer-a", stock_quantity: 5 });

    const response = await patchInventory(patchRequest({ stockQuantity: 5 }), {
      params: Promise.resolve({ id: "offer-a" }),
    });

    expect(response.status).toBe(200);
    expect(offers.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "offer-a" },
      data: { stock_quantity: 5 },
    }));
  });
});
