import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    refundRecords: { findUnique: vi.fn() },
    orders: { findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(() => true),
  getSession: vi.fn(),
}));

import { POST } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

const sessionMock = vi.mocked(getSession);
const db = prisma as unknown as {
  refundRecords: { findUnique: ReturnType<typeof vi.fn> };
  orders: { findUnique: ReturnType<typeof vi.fn> };
};

const order = {
  id: "order-refund-test",
  status: "PAID",
  total_buyer_pence: 1000,
  stripe_payment_intent_id: "pi_test_refund",
  refunds: [],
};

function refundRequest(amountPence = 500) {
  return new Request("http://localhost/api/admin/refunds", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({
      orderId: "order-refund-test",
      amountPence,
      requestKey: "123e4567-e89b-12d3-a456-426614174000",
      reason: "Test refund",
    }),
  });
}

describe("admin refund release gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.mockResolvedValue({ id: "admin-a", role: "ADMIN" } as never);
    db.refundRecords.findUnique.mockResolvedValue(null);
    db.orders.findUnique.mockResolvedValue(order);
  });

  it("fails closed for paid orders until supplier transfer reversals are implemented", async () => {
    const response = await POST(refundRequest());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Refunds are temporarily disabled until supplier-transfer reversals and refund allocation are implemented.",
    });
  });

  it("returns an existing idempotent refund before applying the release gate", async () => {
    db.refundRecords.findUnique.mockResolvedValue({
      stripe_refund_id: "re_already_created",
      order_id: "order-refund-test",
      amount_pence: 500,
    });

    const response = await POST(refundRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      success: true,
      refundId: "re_already_created",
      amountPence: 500,
      duplicate: true,
    });
    expect(db.orders.findUnique).not.toHaveBeenCalled();
  });


  it("rejects reuse of an idempotency key for a different order or amount", async () => {
    db.refundRecords.findUnique.mockResolvedValue({
      stripe_refund_id: "re_already_created",
      order_id: "another-order",
      amount_pence: 500,
    });

    const response = await POST(refundRequest());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Idempotency key was already used for a different refund request.",
    });
    expect(db.orders.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an amount above the remaining refundable balance", async () => {
    db.orders.findUnique.mockResolvedValue({
      ...order,
      refunds: [{ amount_pence: 700 }],
    });

    const response = await POST(refundRequest(400));

    expect(response.status).toBe(400);
  });

  it("rejects non-admin callers", async () => {
    sessionMock.mockResolvedValue({ id: "supplier-a", role: "SUPPLIER" } as never);

    const response = await POST(refundRequest());

    expect(response.status).toBe(403);
    expect(db.refundRecords.findUnique).not.toHaveBeenCalled();
  });
});
