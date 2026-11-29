import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    refundRecords: { findUnique: vi.fn() },
    orders: { findUnique: vi.fn() },
    supplierTransfers: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(() => true),
  getSession: vi.fn(),
}));

vi.mock("@/lib/stripe", () => ({ getStripe: vi.fn() }));

import { POST } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";

const sessionMock = vi.mocked(getSession);
const db = prisma as unknown as {
  refundRecords: { findUnique: ReturnType<typeof vi.fn> };
  orders: { findUnique: ReturnType<typeof vi.fn> };
  supplierTransfers: { findMany: ReturnType<typeof vi.fn> };
  $transaction: ReturnType<typeof vi.fn>;
};
const createRefund = vi.fn();
const listTransfers = vi.fn();
const createRefundRecord = vi.fn();
const updateOrder = vi.fn();
const stripeMock = {
  refunds: { create: createRefund },
  transfers: { list: listTransfers },
};

const order = {
  id: "order-refund-test",
  status: "PAID",
  total_buyer_pence: 1000,
  stripe_payment_intent_id: "pi_test_refund",
  refunds: [],
};

function refundRequest() {
  return new Request("http://localhost/api/admin/refunds", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({
      orderId: "order-refund-test",
      amountPence: 500,
      requestKey: "123e4567-e89b-12d3-a456-426614174000",
      reason: "Test refund",
    }),
  });
}

describe("admin refunds with separate supplier transfers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.mockResolvedValue({ id: "admin-a", role: "ADMIN" } as never);
    vi.mocked(getStripe).mockReturnValue(stripeMock as never);
    db.refundRecords.findUnique.mockResolvedValue(null);
    db.orders.findUnique.mockResolvedValue(order);
    db.supplierTransfers.findMany.mockResolvedValue([]);
    listTransfers.mockResolvedValue({ data: [], has_more: false });
    createRefund.mockResolvedValue({ id: "re_test_refund" });
    createRefundRecord.mockResolvedValue({});
    updateOrder.mockResolvedValue({});
    db.$transaction.mockImplementation(async (callback) => callback({
      refundRecords: { create: createRefundRecord },
      orders: { update: updateOrder },
    }));
  });

  it("blocks a refund when a supplier transfer is recorded as paid", async () => {
    db.supplierTransfers.findMany.mockResolvedValue([
      { id: "supplier-transfer-1", status: "PAID", stripe_transfer_id: "tr_test_1" },
    ]);

    const response = await POST(refundRequest());

    expect(response.status).toBe(409);
    expect(createRefund).not.toHaveBeenCalled();
    expect(listTransfers).not.toHaveBeenCalled();
  });

  it("also blocks a transfer that exists in Stripe but is missing from the local ledger", async () => {
    listTransfers.mockResolvedValue({ data: [{ id: "tr_orphaned" }], has_more: false });

    const response = await POST(refundRequest());

    expect(response.status).toBe(409);
    expect(createRefund).not.toHaveBeenCalled();
  });

  it("allows a refund before supplier funds have been transferred and does not use reverse_transfer", async () => {
    db.supplierTransfers.findMany.mockResolvedValue([
      { id: "supplier-transfer-held", status: "HOLD", stripe_transfer_id: null },
    ]);

    const response = await POST(refundRequest());

    expect(response.status).toBe(200);
    expect(createRefund).toHaveBeenCalledWith({
      payment_intent: "pi_test_refund",
      amount: 500,
      metadata: { orderId: "order-refund-test", reason: "Test refund" },
    }, { idempotencyKey: "cards-refund-123e4567-e89b-12d3-a456-426614174000" });
    expect(createRefund.mock.calls[0][0]).not.toHaveProperty("reverse_transfer");
    expect(createRefundRecord).toHaveBeenCalledOnce();
    expect(updateOrder).toHaveBeenCalledOnce();
  });
});
