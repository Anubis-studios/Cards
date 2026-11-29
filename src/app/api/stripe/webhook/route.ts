import Stripe from "stripe";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";

async function settleOrder(intent: Stripe.PaymentIntent) {
  const orderId = intent.metadata.orderId;
  if (!orderId) throw new Error("PaymentIntent is missing orderId metadata");
  const order = await prisma.orders.findUnique({
    where: { id: orderId },
    include: { order_items: { include: { offer: { include: { supplier: true } } } } },
  });
  if (!order) throw new Error("Order not found for successful payment");
  if (order.status === "FULFILLED" || order.status === "REFUNDED" || order.status === "PARTIALLY_REFUNDED") return;
  await prisma.orders.update({ where: { id: order.id }, data: { status: "PAID" } });

  const groups = new Map<string, { supplier: typeof order.order_items[number]["offer"]["supplier"]; goodsBuyer: number; goodsSupplier: number }>();
  for (const item of order.order_items) {
    const supplier = item.offer.supplier;
    const group = groups.get(supplier.id) ?? { supplier, goodsBuyer: 0, goodsSupplier: 0 };
    group.goodsBuyer += item.unit_price_pence * item.quantity;
    group.goodsSupplier += item.supplier_unit_price_pence * item.quantity;
    groups.set(supplier.id, group);
  }
  const buyerGoodsTotal = [...groups.values()].reduce((sum, group) => sum + group.goodsBuyer, 0);
  const chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id;
  if (!chargeId) throw new Error("Successful PaymentIntent has no charge to fund supplier transfers");

  const stripe = getStripe();
  let shippingRemaining = order.shipping_pence;
  const groupEntries = [...groups.entries()];
  for (let index = 0; index < groupEntries.length; index++) {
    const [supplierId, group] = groupEntries[index];
    const shippingShare = index === groupEntries.length - 1 ? shippingRemaining : (buyerGoodsTotal > 0 ? Math.floor(order.shipping_pence * group.goodsBuyer / buyerGoodsTotal) : 0);
    shippingRemaining -= shippingShare;
    const amount = group.goodsSupplier + shippingShare;
    const existing = await prisma.supplierTransfers.findUnique({ where: { order_id_supplier_id: { order_id: order.id, supplier_id: supplierId } } });
    if (existing?.stripe_transfer_id || existing?.status === "HOLD") continue;
    if (group.supplier.payout_hold) {
      await prisma.supplierTransfers.upsert({
        where: { order_id_supplier_id: { order_id: order.id, supplier_id: supplierId } },
        create: { order_id: order.id, supplier_id: supplierId, amount_pence: amount, status: "HOLD" },
        update: { amount_pence: amount, status: "HOLD" },
      });
      continue;
    }
    if (!group.supplier.stripe_account_id || !group.supplier.stripe_transfers_enabled) {
      await prisma.supplierTransfers.upsert({
        where: { order_id_supplier_id: { order_id: order.id, supplier_id: supplierId } },
        create: { order_id: order.id, supplier_id: supplierId, amount_pence: amount, status: "FAILED" },
        update: { amount_pence: amount, status: "FAILED" },
      });
      continue;
    }
    try {
      const transfer = await stripe.transfers.create({
        amount,
        currency: "gbp",
        destination: group.supplier.stripe_account_id,
        source_transaction: chargeId,
        transfer_group: order.id,
        metadata: { orderId: order.id, supplierId },
      }, { idempotencyKey: `cards-transfer-${order.id}-${supplierId}` });
      await prisma.supplierTransfers.upsert({
        where: { order_id_supplier_id: { order_id: order.id, supplier_id: supplierId } },
        create: { order_id: order.id, supplier_id: supplierId, amount_pence: amount, stripe_transfer_id: transfer.id, status: "PAID" },
        update: { amount_pence: amount, stripe_transfer_id: transfer.id, status: "PAID" },
      });
    } catch {
      await prisma.supplierTransfers.upsert({
        where: { order_id_supplier_id: { order_id: order.id, supplier_id: supplierId } },
        create: { order_id: order.id, supplier_id: supplierId, amount_pence: amount, status: "FAILED" },
        update: { amount_pence: amount, status: "FAILED" },
      });
    }
  }
}

async function releaseStock(intent: Stripe.PaymentIntent) {
  const orderId = intent.metadata.orderId;
  if (!orderId) return;
  await prisma.$transaction(async (tx) => {
    const changed = await tx.orders.updateMany({ where: { id: orderId, status: "PAYMENT_PROCESSING" }, data: { status: "FAILED" } });
    if (!changed.count) return;
    const order = await tx.orders.findUnique({ where: { id: orderId }, include: { order_items: true } });
    if (!order) return;
    for (const item of order.order_items) {
      await tx.supplierOffers.update({ where: { id: item.offer_id }, data: { stock_quantity: { increment: item.quantity } } });
    }
  });
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature" }, { status: 400 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const processed = await prisma.stripeWebhookEvents.findUnique({ where: { event_id: event.id } });
  if (processed) return NextResponse.json({ received: true, duplicate: true });

  try {
    if (event.type === "payment_intent.succeeded") {
      await settleOrder(event.data.object as Stripe.PaymentIntent);
    } else if (event.type === "payment_intent.canceled") {
      await releaseStock(event.data.object as Stripe.PaymentIntent);
    } else if (event.type === "account.updated") {
      const account = event.data.object as Stripe.Account;
      const supplierId = account.metadata?.supplierId;
      if (supplierId) {
        await prisma.suppliers.updateMany({
          where: { id: supplierId, stripe_account_id: account.id },
          data: {
            stripe_charges_enabled: account.charges_enabled,
            stripe_payouts_enabled: account.payouts_enabled,
            stripe_details_submitted: account.details_submitted,
            stripe_transfers_enabled: account.capabilities?.transfers === "active",
          },
        });
      } else {
        await prisma.suppliers.updateMany({
          where: { stripe_account_id: account.id },
          data: {
            stripe_charges_enabled: account.charges_enabled,
            stripe_payouts_enabled: account.payouts_enabled,
            stripe_details_submitted: account.details_submitted,
            stripe_transfers_enabled: account.capabilities?.transfers === "active",
          },
        });
      }
    }
    await prisma.stripeWebhookEvents.create({ data: { event_id: event.id, event_type: event.type } });
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed", { eventId: event.id, type: event.type, message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: "Webhook processing failed; Stripe should retry." }, { status: 500 });
  }
}
