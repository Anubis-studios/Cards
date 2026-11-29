import { OrderStatus, UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  const { id } = await context.params;
  const record = await prisma.supplierTransfers.findUnique({ where: { id }, include: { supplier: true, order: true } });
  if (!record) return NextResponse.json({ error: "Transfer record not found" }, { status: 404 });
  if (record.stripe_transfer_id) return NextResponse.json({ success: true, transferId: record.stripe_transfer_id });
  const payableStatuses: OrderStatus[] = [OrderStatus.PAID, OrderStatus.PARTIALLY_FULFILLED, OrderStatus.FULFILLED];
  if (!payableStatuses.includes(record.order.status)) {
    return NextResponse.json({ error: "Cannot release supplier funds for an order that is not in a payable state." }, { status: 409 });
  }
  if (record.supplier.payout_hold) return NextResponse.json({ error: "Supplier payouts are on hold." }, { status: 409 });
  if (!record.supplier.stripe_account_id || !record.supplier.stripe_transfers_enabled) return NextResponse.json({ error: "Supplier Stripe transfer capability is not active." }, { status: 409 });
  if (!record.order.stripe_payment_intent_id) return NextResponse.json({ error: "Order has no PaymentIntent." }, { status: 409 });

  const stripe = getStripe();
  const intent = await stripe.paymentIntents.retrieve(record.order.stripe_payment_intent_id);
  const chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id;
  if (!chargeId) return NextResponse.json({ error: "Payment has no charge available for transfer." }, { status: 409 });
  const transfer = await stripe.transfers.create({
    amount: record.amount_pence,
    currency: "gbp",
    destination: record.supplier.stripe_account_id,
    source_transaction: chargeId,
    transfer_group: record.order_id,
    // Keep these parameters identical to the webhook settlement path. Stripe
    // rejects reuse of an idempotency key when request parameters differ.
    metadata: { orderId: record.order_id, supplierId: record.supplier_id },
  }, { idempotencyKey: `cards-transfer-${record.order_id}-${record.supplier_id}` });
  await prisma.supplierTransfers.update({ where: { id }, data: { stripe_transfer_id: transfer.id, status: "PAID", transfer_locked_until: null, transfer_last_error: null } });
  return NextResponse.json({ success: true, transferId: transfer.id });
}
