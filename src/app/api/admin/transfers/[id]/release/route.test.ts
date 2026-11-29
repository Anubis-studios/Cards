import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    supplierTransfers: { findUnique: vi.fn(), update: vi.fn() },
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
const findTransfer = prisma.supplierTransfers.findUnique as unknown as ReturnType<typeof vi.fn>;
const updateTransfer = prisma.supplierTransfers.update as unknown as ReturnType<typeof vi.fn>;
const retrieveIntent = vi.fn();
const createTransfer = vi.fn();
const stripeMock = {
  paymentIntents: { retrieve: retrieveIntent },
  transfers: { create: createTransfer },
};

const record = {
  id: "supplier-transfer-test",
  order_id: "order-test",
  supplier_id: "supplier-test",
  amount_pence: 800,
  stripe_transfer_id: null,
  supplier: {
    payout_hold: false,
    stripe_account_id: "acct_test",
    stripe_transfers_enabled: true,
  },
  order: {
    status: "PARTIALLY_REFUNDED",
    stripe_payment_intent_id: "pi_test",
  },
};

function releaseRequest() {
  return new Request("http://localhost/api/admin/transfers/supplier-transfer-test/release", {
    method: "POST",
    headers: { origin: "http://localhost" },
  });
}

describe("admin supplier transfer release guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.mockResolvedValue({ id: "admin-a", role: "ADMIN" } as never);
    findTransfer.mockResolvedValue(record);
    retrieveIntent.mockResolvedValue({ latest_charge: "ch_test" });
    createTransfer.mockResolvedValue({ id: "tr_test_created" });
    vi.mocked(getStripe).mockReturnValue(stripeMock as never);
  });

  it.each(["PARTIALLY_REFUNDED", "REFUNDED", "CANCELLED", "FAILED"])(
    "blocks a payout release for an order in %s state",
    async (status) => {
      findTransfer.mockResolvedValue({ ...record, order: { ...record.order, status } });

      const response = await POST(releaseRequest(), {
        params: Promise.resolve({ id: "supplier-transfer-test" }),
      });

      expect(response.status).toBe(409);
      expect(vi.mocked(getStripe)).not.toHaveBeenCalled();
      expect(updateTransfer).not.toHaveBeenCalled();
    },
  );

  it("uses the same idempotent Stripe request parameters as webhook settlement", async () => {
    findTransfer.mockResolvedValue({
      ...record,
      order: { ...record.order, status: "PAID" },
    });

    const response = await POST(releaseRequest(), {
      params: Promise.resolve({ id: "supplier-transfer-test" }),
    });

    expect(response.status).toBe(200);
    expect(createTransfer).toHaveBeenCalledWith({
      amount: 800,
      currency: "gbp",
      destination: "acct_test",
      source_transaction: "ch_test",
      transfer_group: "order-test",
      metadata: { orderId: "order-test", supplierId: "supplier-test" },
    }, { idempotencyKey: "cards-transfer-order-test-supplier-test" });
    expect(updateTransfer).toHaveBeenCalledWith({
      where: { id: "supplier-transfer-test" },
      data: { stripe_transfer_id: "tr_test_created", status: "PAID", transfer_locked_until: null, transfer_last_error: null },
    });
  });
});
