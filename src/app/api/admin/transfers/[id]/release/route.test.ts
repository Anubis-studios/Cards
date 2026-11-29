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
});
