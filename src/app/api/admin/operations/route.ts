import { UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getIntegrationReadiness } from "@/lib/integration-readiness";

export const runtime = "nodejs";

// Jobs eligible but still pending for 15 minutes, or processing jobs whose
// lease has expired, need operator attention rather than silently aging.
const QUEUE_STALE_AFTER_MS = 15 * 60 * 1000;
const WORKER_STALE_AFTER_MS = 20 * 60 * 1000;

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const now = new Date();
  const staleBefore = new Date(now.getTime() - QUEUE_STALE_AFTER_MS);
  const workerStaleBefore = new Date(now.getTime() - WORKER_STALE_AFTER_MS);
  const [
    emailPending,
    emailFailed,
    emailProcessing,
    emailDead,
    emailStalePending,
    emailExpiredLease,
    transferPending,
    transferFailed,
    transferProcessing,
    transferHold,
    transferDead,
    transferStalePending,
    transferExpiredLease,
    ordersPaymentProcessing,
    ordersPaid,
    ordersPartiallyRefunded,
    workerHeartbeats,
  ] = await Promise.all([
    prisma.dispatchEmailOutbox.count({ where: { status: "PENDING" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "FAILED" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "PROCESSING" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "DEAD" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "PENDING", next_attempt_at: { lt: staleBefore } } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "PROCESSING", OR: [{ locked_until: { lt: now } }, { locked_until: null }] } }),
    prisma.supplierTransfers.count({ where: { status: "PENDING" } }),
    prisma.supplierTransfers.count({ where: { status: "FAILED" } }),
    prisma.supplierTransfers.count({ where: { status: "PROCESSING" } }),
    prisma.supplierTransfers.count({ where: { status: "HOLD" } }),
    prisma.supplierTransfers.count({ where: { status: "DEAD" } }),
    prisma.supplierTransfers.count({ where: { status: "PENDING", transfer_next_attempt_at: { lt: staleBefore } } }),
    prisma.supplierTransfers.count({ where: { status: "PROCESSING", OR: [{ transfer_locked_until: { lt: now } }, { transfer_locked_until: null }] } }),
    prisma.orders.count({ where: { status: "PAYMENT_PROCESSING" } }),
    prisma.orders.count({ where: { status: "PAID" } }),
    prisma.orders.count({ where: { status: "PARTIALLY_REFUNDED" } }),
    prisma.workerHeartbeats.findMany({ where: { worker: { in: ["dispatch-email-outbox", "stripe-transfer-recovery", "cleanup-orphaned-uploads"] } } }),
  ]);

  const heartbeatFor = (worker: string) => {
    const record = workerHeartbeats.find((item: { worker: string }) => item.worker === worker);
    const activityAt = record?.status === "RUNNING" ? record.started_at : record?.completed_at;
    const stale = !activityAt || activityAt < workerStaleBefore;
    return {
      status: record?.status ?? "NEVER_RUN",
      startedAt: record?.started_at?.toISOString() ?? null,
      completedAt: record?.completed_at?.toISOString() ?? null,
      processed: record?.processed ?? 0,
      succeeded: record?.succeeded ?? 0,
      deferred: record?.deferred ?? 0,
      stale,
      attentionRequired: stale || record?.status === "FAILED",
    };
  };

  return NextResponse.json({
    generatedAt: now.toISOString(),
    integrations: getIntegrationReadiness(),
    workers: {
      dispatchEmailOutbox: heartbeatFor("dispatch-email-outbox"),
      stripeTransferRecovery: heartbeatFor("stripe-transfer-recovery"),
      orphanedUploadCleanup: heartbeatFor("cleanup-orphaned-uploads"),
    },
    dispatchEmailOutbox: {
      pending: emailPending,
      failed: emailFailed,
      processing: emailProcessing,
      dead: emailDead,
      stalePending: emailStalePending,
      expiredLease: emailExpiredLease,
      attentionRequired: emailFailed + emailDead + emailStalePending + emailExpiredLease,
    },
    supplierTransfers: {
      pending: transferPending,
      failed: transferFailed,
      processing: transferProcessing,
      held: transferHold,
      dead: transferDead,
      stalePending: transferStalePending,
      expiredLease: transferExpiredLease,
      attentionRequired: transferFailed + transferDead + transferStalePending + transferExpiredLease,
    },
    orders: {
      paymentProcessing: ordersPaymentProcessing,
      paid: ordersPaid,
      partiallyRefunded: ordersPartiallyRefunded,
    },
  });
}
