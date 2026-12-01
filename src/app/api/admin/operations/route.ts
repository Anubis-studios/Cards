import { UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";

// Jobs eligible but still pending for 15 minutes, or processing jobs whose
// lease has expired, need operator attention rather than silently aging.
const STALE_AFTER_MS = 15 * 60 * 1000;

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_AFTER_MS);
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
  ]);

  return NextResponse.json({
    generatedAt: now.toISOString(),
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
