import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import { isTrustedGitHubActionsRequest } from "@/lib/github-actions-auth";
import { finishWorkerHeartbeat, startWorkerHeartbeat } from "@/lib/worker-heartbeat";

export const runtime = "nodejs";
const MAX_ATTEMPTS = 12;
const BATCH_SIZE = 10;
const PAYABLE_STATUSES = ["PAID", "PARTIALLY_FULFILLED", "FULFILLED"] as const;

export async function POST(request: Request) {
  if (!await isTrustedGitHubActionsRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await startWorkerHeartbeat("stripe-transfer-recovery");
  let transferred = 0;
  let deferred = 0;
  try {
  for (let i = 0; i < BATCH_SIZE; i += 1) {
    const now = new Date();
    const eligible = {
      status: { in: ["PENDING", "FAILED", "PROCESSING", "HOLD"] },
      transfer_attempts: { lt: MAX_ATTEMPTS },
      transfer_next_attempt_at: { lte: now },
      OR: [{ transfer_locked_until: null }, { transfer_locked_until: { lte: now } }],
      supplier: { is: { payout_hold: false, stripe_transfers_enabled: true, stripe_account_id: { not: null } } },
      order: { is: { status: { in: [...PAYABLE_STATUSES] }, stripe_payment_intent_id: { not: null } } },
    };
    const candidate = await prisma.supplierTransfers.findFirst({
      where: eligible,
      orderBy: [{ transfer_next_attempt_at: "asc" }, { created_at: "asc" }],
    });
    if (!candidate) break;

    const leaseUntil = new Date(now.getTime() + 10 * 60 * 1000);
    const claimed = await prisma.supplierTransfers.updateMany({
      where: { id: candidate.id, ...eligible },
      data: { status: "PROCESSING", transfer_locked_until: leaseUntil, transfer_attempts: { increment: 1 } },
    });
    if (!claimed.count) continue;

    try {
      const record = await prisma.supplierTransfers.findUnique({
        where: { id: candidate.id },
        include: { supplier: true, order: true },
      });
      if (!record) throw new Error("Supplier transfer record not found");
      if (!record.order.stripe_payment_intent_id) throw new Error("Order has no PaymentIntent");
      if (!record.supplier.stripe_account_id || !record.supplier.stripe_transfers_enabled || record.supplier.payout_hold) {
        throw new Error("Supplier is not currently eligible to receive transfers");
      }
      if (!PAYABLE_STATUSES.includes(record.order.status as typeof PAYABLE_STATUSES[number])) {
        throw new Error("Order is not in a payable state");
      }
      if (!Number.isSafeInteger(record.amount_pence) || record.amount_pence <= 0) {
        throw new Error("Supplier transfer amount is invalid");
      }

      const stripe = getStripe();
      const intent = await stripe.paymentIntents.retrieve(record.order.stripe_payment_intent_id);
      if (intent.status !== "succeeded") throw new Error("PaymentIntent has not succeeded");
      const chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id;
      if (!chargeId) throw new Error("PaymentIntent has no charge available for transfer");
      const transfer = await stripe.transfers.create({
        amount: record.amount_pence,
        currency: "gbp",
        destination: record.supplier.stripe_account_id,
        source_transaction: chargeId,
        transfer_group: record.order_id,
        metadata: { orderId: record.order_id, supplierId: record.supplier_id },
      }, { idempotencyKey: `cards-transfer-${record.order_id}-${record.supplier_id}` });
      await prisma.supplierTransfers.update({
        where: { id: record.id },
        data: { stripe_transfer_id: transfer.id, status: "PAID", transfer_locked_until: null, transfer_last_error: null },
      });
      transferred += 1;
    } catch (error) {
      const attempts = candidate.transfer_attempts + 1;
      const exhausted = attempts >= MAX_ATTEMPTS;
      const delayMinutes = Math.min(2 ** Math.min(attempts, 8), 360);
      await prisma.supplierTransfers.update({
        where: { id: candidate.id },
        data: {
          status: exhausted ? "DEAD" : "FAILED",
          transfer_next_attempt_at: new Date(Date.now() + delayMinutes * 60 * 1000),
          transfer_locked_until: null,
          transfer_last_error: error instanceof Error ? error.message.slice(0, 240) : "Unknown transfer error",
        },
      });
      deferred += 1;
    }
  }

  await finishWorkerHeartbeat("stripe-transfer-recovery", { processed: transferred + deferred, succeeded: transferred, deferred });
  return NextResponse.json({ processed: transferred + deferred, transferred, deferred });
  } catch {
    await finishWorkerHeartbeat("stripe-transfer-recovery", { processed: transferred + deferred, succeeded: transferred, deferred }, "FAILED").catch(() => undefined);
    return NextResponse.json({ error: "Worker execution failed" }, { status: 500 });
  }
}
