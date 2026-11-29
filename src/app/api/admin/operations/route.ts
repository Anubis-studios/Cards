import { UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const [
    emailPending,
    emailFailed,
    emailProcessing,
    emailDead,
    transferPending,
    transferFailed,
    transferProcessing,
    transferHold,
    transferDead,
    ordersPaymentProcessing,
    ordersPaid,
    ordersPartiallyRefunded,
  ] = await Promise.all([
    prisma.dispatchEmailOutbox.count({ where: { status: "PENDING" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "FAILED" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "PROCESSING" } }),
    prisma.dispatchEmailOutbox.count({ where: { status: "DEAD" } }),
    prisma.supplierTransfers.count({ where: { status: "PENDING" } }),
    prisma.supplierTransfers.count({ where: { status: "FAILED" } }),
    prisma.supplierTransfers.count({ where: { status: "PROCESSING" } }),
    prisma.supplierTransfers.count({ where: { status: "HOLD" } }),
    prisma.supplierTransfers.count({ where: { status: "DEAD" } }),
    prisma.orders.count({ where: { status: "PAYMENT_PROCESSING" } }),
    prisma.orders.count({ where: { status: "PAID" } }),
    prisma.orders.count({ where: { status: "PARTIALLY_REFUNDED" } }),
  ]);

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    dispatchEmailOutbox: {
      pending: emailPending,
      failed: emailFailed,
      processing: emailProcessing,
      dead: emailDead,
      attentionRequired: emailFailed + emailDead,
    },
    supplierTransfers: {
      pending: transferPending,
      failed: transferFailed,
      processing: transferProcessing,
      held: transferHold,
      dead: transferDead,
      attentionRequired: transferFailed + transferDead,
    },
    orders: {
      paymentProcessing: ordersPaymentProcessing,
      paid: ordersPaid,
      partiallyRefunded: ordersPartiallyRefunded,
    },
  });
}
