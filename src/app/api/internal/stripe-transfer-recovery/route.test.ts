import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst, updateMany, findUnique, update, isTrustedGitHubActionsRequest, getStripe, startWorkerHeartbeat, finishWorkerHeartbeat } = vi.hoisted(() => ({
  findFirst: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn(), update: vi.fn(),
  isTrustedGitHubActionsRequest: vi.fn(), getStripe: vi.fn(), startWorkerHeartbeat: vi.fn(), finishWorkerHeartbeat: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { supplierTransfers: { findFirst, updateMany, findUnique, update } } }));
vi.mock("@/lib/github-actions-auth", () => ({ isTrustedGitHubActionsRequest }));
vi.mock("@/lib/stripe", () => ({ getStripe }));
vi.mock("@/lib/worker-heartbeat", () => ({ startWorkerHeartbeat, finishWorkerHeartbeat }));
import { POST } from "./route";

const retrieve = vi.fn();
const create = vi.fn();
const stripe = { paymentIntents: { retrieve }, transfers: { create } };
const record = {
  id: "transfer-row-1", order_id: "order-1", supplier_id: "supplier-1", amount_pence: 900,
  supplier: { payout_hold: false, stripe_account_id: "acct_test", stripe_transfers_enabled: true },
  order: { status: "PAID", stripe_payment_intent_id: "pi_test" },
};
const request = () => new Request("http://localhost/api/internal/stripe-transfer-recovery", { method: "POST" });

describe("Stripe transfer recovery worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isTrustedGitHubActionsRequest.mockResolvedValue(true);
    startWorkerHeartbeat.mockResolvedValue({});
    finishWorkerHeartbeat.mockResolvedValue({});
    findFirst.mockResolvedValue(null);
    updateMany.mockResolvedValue({ count: 1 });
    findUnique.mockResolvedValue(record);
    update.mockResolvedValue({});
    retrieve.mockResolvedValue({ status: "succeeded", latest_charge: "ch_test" });
    create.mockResolvedValue({ id: "tr_recovered" });
    getStripe.mockReturnValue(stripe);
  });

  it("rejects requests without an approved GitHub Actions OIDC token", async () => {
    isTrustedGitHubActionsRequest.mockResolvedValue(false);
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
    expect(startWorkerHeartbeat).not.toHaveBeenCalled();
  });

  it("returns an empty result when there are no eligible transfers", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ processed: 0, transferred: 0, deferred: 0 });
    expect(startWorkerHeartbeat).toHaveBeenCalledWith("stripe-transfer-recovery");
    expect(finishWorkerHeartbeat).toHaveBeenCalledWith("stripe-transfer-recovery", { processed: 0, succeeded: 0, deferred: 0 });
  });

  it("claims and recovers a failed transfer with the same Stripe idempotency key", async () => {
    findFirst.mockResolvedValueOnce({ id: record.id, transfer_attempts: 1 }).mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(finishWorkerHeartbeat).toHaveBeenCalledWith("stripe-transfer-recovery", { processed: 1, succeeded: 1, deferred: 0 });
    expect(create).toHaveBeenCalledWith({
      amount: 900, currency: "gbp", destination: "acct_test", source_transaction: "ch_test",
      transfer_group: "order-1", metadata: { orderId: "order-1", supplierId: "supplier-1" },
    }, { idempotencyKey: "cards-transfer-order-1-supplier-1" });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: record.id }, data: expect.objectContaining({ stripe_transfer_id: "tr_recovered", status: "PAID", transfer_locked_until: null }),
    }));
  });

  it("releases the lease and schedules bounded retry after a transient Stripe error", async () => {
    findFirst.mockResolvedValueOnce({ id: record.id, transfer_attempts: 1 }).mockResolvedValue(null);
    create.mockRejectedValueOnce(new Error("temporary Stripe failure"));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: record.id },
      data: expect.objectContaining({ status: "FAILED", transfer_locked_until: null, transfer_last_error: "temporary Stripe failure" }),
    }));
  });

  it("dead-letters a transfer after the twelfth attempt", async () => {
    findFirst.mockResolvedValueOnce({ id: record.id, transfer_attempts: 11 }).mockResolvedValue(null);
    create.mockRejectedValueOnce(new Error("permanent failure"));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "DEAD" }) }));
  });

  it("does not process a candidate when another worker wins the lease claim", async () => {
    findFirst.mockResolvedValueOnce({ id: record.id, transfer_attempts: 2 }).mockResolvedValue(null);
    updateMany.mockResolvedValueOnce({ count: 0 });

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ processed: 0, transferred: 0, deferred: 0 });
    expect(findUnique).not.toHaveBeenCalled();
    expect(retrieve).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("does not create a transfer if the PaymentIntent is not successful", async () => {
    findFirst.mockResolvedValueOnce({ id: record.id, transfer_attempts: 0 }).mockResolvedValue(null);
    retrieve.mockResolvedValueOnce({ status: "processing", latest_charge: null });

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(create).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: record.id },
      data: expect.objectContaining({ status: "FAILED", transfer_locked_until: null }),
    }));
  });

  it("does not transfer if supplier payout eligibility changes after candidate selection", async () => {
    findFirst.mockResolvedValueOnce({ id: record.id, transfer_attempts: 0 }).mockResolvedValue(null);
    findUnique.mockResolvedValueOnce({
      ...record,
      supplier: { ...record.supplier, payout_hold: true },
    });

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(create).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: record.id },
      data: expect.objectContaining({ status: "FAILED", transfer_locked_until: null }),
    }));
  });
});
