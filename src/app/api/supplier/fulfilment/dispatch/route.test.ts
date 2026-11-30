import { beforeEach, describe, expect, it, vi } from "vitest";
import { FulfilmentStatus, UserRole } from "@/generated/prisma/client";

const { findUniqueSupplier, findFirst, updateMany, findUniqueOrThrow, upsert, transaction, assertSameOrigin, getSession } = vi.hoisted(() => ({
  findUniqueSupplier: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  upsert: vi.fn(),
  transaction: vi.fn(),
  assertSameOrigin: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    suppliers: { findUnique: findUniqueSupplier },
    fulfilmentOrders: { findFirst },
    $transaction: transaction,
  },
}));
vi.mock("@/lib/auth", () => ({ assertSameOrigin, getSession }));

import { POST } from "./route";

const tx = {
  fulfilmentOrders: { updateMany, findUniqueOrThrow },
  dispatchEmailOutbox: { upsert },
};

function request() {
  return new Request("http://localhost/api/supplier/fulfilment/dispatch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fulfilmentId: "fulfilment-1",
      carrier: "Royal Mail",
      trackingNumber: "TRACK1234",
      trackingUrl: "https://tracking.example.test/TRACK1234",
      insuredConfirmed: true,
    }),
  });
}

describe("supplier fulfilment dispatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assertSameOrigin.mockReturnValue(true);
    getSession.mockResolvedValue({ id: "user-1", role: UserRole.SUPPLIER });
    findUniqueSupplier.mockResolvedValue({ id: "supplier-1", is_active: true, onboarding_status: "ACTIVE" });
    findFirst.mockResolvedValue({
      id: "fulfilment-1",
      supplier_id: "supplier-1",
      status: FulfilmentStatus.PROCESSING,
      order: { order_items: [{ unit_price_pence: 1000, quantity: 1 }] },
    });
    updateMany.mockResolvedValue({ count: 1 });
    findUniqueOrThrow.mockResolvedValue({ id: "fulfilment-1", status: FulfilmentStatus.DISPATCHED });
    upsert.mockResolvedValue({});
    transaction.mockImplementation(async (callback: (client: { fulfilmentOrders: { updateMany: typeof updateMany; findUniqueOrThrow: typeof findUniqueOrThrow }; dispatchEmailOutbox: { upsert: typeof upsert } }) => Promise<unknown>) => callback(tx));
  });

  it("atomically claims an eligible fulfilment before queuing the buyer notification", async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: "fulfilment-1",
        supplier_id: "supplier-1",
        status: { in: [FulfilmentStatus.PENDING, FulfilmentStatus.READY_TO_DISPATCH, FulfilmentStatus.PROCESSING] },
      },
      data: expect.objectContaining({ status: FulfilmentStatus.DISPATCHED, tracking_number: "TRACK1234" }),
    }));
    expect(findUniqueOrThrow).toHaveBeenCalledWith({ where: { id: "fulfilment-1" } });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("returns a conflict and does not enqueue email if another request wins the dispatch transition", async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "This fulfilment has already changed and cannot be dispatched again." });
    expect(findUniqueOrThrow).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("rejects an ineligible fulfilment before opening a transaction", async () => {
    findFirst.mockResolvedValueOnce({
      id: "fulfilment-1",
      supplier_id: "supplier-1",
      status: FulfilmentStatus.DISPATCHED,
      order: { order_items: [] },
    });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(transaction).not.toHaveBeenCalled();
  });
});
