import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    suppliers: { update: vi.fn() },
    supplierOffers: { updateMany: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(() => true),
  getSession: vi.fn(),
}));

import { PATCH } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

const sessionMock = vi.mocked(getSession);
const supplierUpdate = prisma.suppliers.update as unknown as ReturnType<typeof vi.fn>;

describe("admin supplier authorization", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a supplier attempting an admin payout-hold action", async () => {
    sessionMock.mockResolvedValue({ id: "supplier-user-a", role: "SUPPLIER" } as never);
    const request = new Request("http://localhost/api/admin/suppliers/supplier-b", {
      method: "PATCH",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({ action: "HOLD_PAYOUTS" }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: "supplier-b" }) });

    expect(response.status).toBe(403);
    expect(supplierUpdate).not.toHaveBeenCalled();
  });
});
