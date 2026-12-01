import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    dispatchEmailOutbox: { count: vi.fn() },
    supplierTransfers: { count: vi.fn() },
    orders: { count: vi.fn() },
    workerHeartbeats: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }));

import { GET } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

const sessionMock = vi.mocked(getSession);
const emailCount = vi.mocked(prisma.dispatchEmailOutbox.count);
const transferCount = vi.mocked(prisma.supplierTransfers.count);
const orderCount = vi.mocked(prisma.orders.count);
const heartbeatFindMany = vi.mocked(prisma.workerHeartbeats.findMany);

function countByStatus(args: { where?: { status?: string; next_attempt_at?: unknown; transfer_next_attempt_at?: unknown; locked_until?: unknown; transfer_locked_until?: unknown; OR?: unknown } }) {
  const where = args.where ?? {};
  if (where.status === "FAILED") return 2;
  if (where.status === "DEAD") return 1;
  if (where.status === "PENDING" && (where.next_attempt_at || where.transfer_next_attempt_at)) return 4;
  if (where.status === "PROCESSING") return 3;
  return 0;
}

describe("admin operations health summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    heartbeatFindMany.mockResolvedValue([] as never);
  });

  it("rejects non-admin sessions without querying operational data", async () => {
    sessionMock.mockResolvedValue({ id: "buyer", role: "BUYER" } as never);
    const response = await GET();
    expect(response.status).toBe(403);
    expect(emailCount).not.toHaveBeenCalled();
    expect(transferCount).not.toHaveBeenCalled();
    expect(orderCount).not.toHaveBeenCalled();
  });

  it("reports failed, dead, overdue and expired-lease jobs as requiring attention", async () => {
    sessionMock.mockResolvedValue({ id: "admin", role: "ADMIN" } as never);
    emailCount.mockImplementation(((args?: Parameters<typeof countByStatus>[0]) =>
      Promise.resolve(countByStatus(args ?? {}))) as never);
    transferCount.mockImplementation(((args?: Parameters<typeof countByStatus>[0]) =>
      Promise.resolve(countByStatus(args ?? {}))) as never);
    orderCount.mockImplementation(((args?: { where?: { status?: string } }) =>
      Promise.resolve(args?.where?.status === "PAID" ? 7 : args?.where?.status === "PAYMENT_PROCESSING" ? 1 : 0)) as never);

    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.dispatchEmailOutbox).toEqual({
      pending: 0, failed: 2, processing: 3, dead: 1,
      stalePending: 4, expiredLease: 3, attentionRequired: 10,
    });
    expect(body.supplierTransfers).toEqual({
      pending: 0, failed: 2, processing: 3, held: 0, dead: 1,
      stalePending: 4, expiredLease: 3, attentionRequired: 10,
    });
    expect(body.orders).toEqual({
      paymentProcessing: 1, paid: 7, partiallyRefunded: 0,
    });
    expect(body.generatedAt).toBeTruthy();
    expect(body.workers.dispatchEmailOutbox).toMatchObject({ status: "NEVER_RUN", stale: true, attentionRequired: true, processed: 0 });
    expect(body.workers.stripeTransferRecovery).toMatchObject({ status: "NEVER_RUN", stale: true, attentionRequired: true, processed: 0 });
    expect(body.workers.orphanedUploadCleanup).toMatchObject({ status: "NEVER_RUN", stale: true, attentionRequired: true, processed: 0 });
    expect(JSON.stringify(body)).not.toContain("email@example.com");
  });

  it("reports recent worker completions and failed worker invocations", async () => {
    sessionMock.mockResolvedValue({ id: "admin", role: "ADMIN" } as never);
    const now = new Date();
    heartbeatFindMany.mockResolvedValue([
      { worker: "dispatch-email-outbox", status: "SUCCEEDED", started_at: now, completed_at: now, processed: 3, succeeded: 2, deferred: 1 },
      { worker: "stripe-transfer-recovery", status: "FAILED", started_at: now, completed_at: now, processed: 1, succeeded: 0, deferred: 1 },
      { worker: "cleanup-orphaned-uploads", status: "SUCCEEDED", started_at: now, completed_at: now, processed: 12, succeeded: 2, deferred: 0 },
    ] as never);
    emailCount.mockResolvedValue(0);
    transferCount.mockResolvedValue(0);
    orderCount.mockResolvedValue(0);

    const response = await GET();
    const body = await response.json();
    expect(body.workers.dispatchEmailOutbox).toMatchObject({
      status: "SUCCEEDED", processed: 3, succeeded: 2, deferred: 1, stale: false, attentionRequired: false,
    });
    expect(body.workers.stripeTransferRecovery).toMatchObject({
      status: "FAILED", processed: 1, succeeded: 0, deferred: 1, stale: false, attentionRequired: true,
    });
    expect(body.workers.orphanedUploadCleanup).toMatchObject({
      status: "SUCCEEDED", processed: 12, succeeded: 2, deferred: 0, stale: false, attentionRequired: false,
    });
  });

  it("allows a small scheduling delay but flags workers older than the 20-minute heartbeat window", async () => {
    sessionMock.mockResolvedValue({ id: "admin", role: "ADMIN" } as never);
    const now = new Date();
    const recent = new Date(now.getTime() - 19 * 60 * 1000);
    const stale = new Date(now.getTime() - 21 * 60 * 1000);
    heartbeatFindMany.mockResolvedValue([
      { worker: "dispatch-email-outbox", status: "SUCCEEDED", started_at: recent, completed_at: recent, processed: 0, succeeded: 0, deferred: 0 },
      { worker: "stripe-transfer-recovery", status: "SUCCEEDED", started_at: stale, completed_at: stale, processed: 0, succeeded: 0, deferred: 0 },
    ] as never);
    emailCount.mockResolvedValue(0);
    transferCount.mockResolvedValue(0);
    orderCount.mockResolvedValue(0);

    const response = await GET();
    const body = await response.json();
    expect(body.workers.dispatchEmailOutbox).toMatchObject({ stale: false, attentionRequired: false });
    expect(body.workers.stripeTransferRecovery).toMatchObject({ stale: true, attentionRequired: true });
    expect(body.workers.orphanedUploadCleanup).toMatchObject({ stale: true, attentionRequired: true });
  });
});
