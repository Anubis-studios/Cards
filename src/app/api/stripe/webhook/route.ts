import Stripe from "stripe";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import { allocateShippingPence } from "@/lib/money";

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
  const chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id;
  if (!chargeId) throw new Error("Successful PaymentIntent has no charge to fund supplier transfers");

  const stripe = getStripe();
  const groupEntries = [...groups.entries()];
  const shippingBySupplier = new Map(allocateShippingPence(order.shipping_pence, groupEntries.map(([supplierId, group]) => ({ supplierId, buyerGoodsPence: group.goodsBuyer }))).map((item) => [item.supplierId, item.amountPence]));
  for (const [supplierId, group] of groupEntries) {
    const shippingShare = shippingBySupplier.get(supplierId) || 0;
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
      throw new Error(`Supplier ${supplierId} is not ready to receive its transfer.`);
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
    } catch (error) {
      await prisma.supplierTransfers.upsert({
        where: { order_id_supplier_id: { order_id: order.id, supplier_id: supplierId } },
        create: { order_id: order.id, supplier_id: supplierId, amount_pence: amount, status: "FAILED" },
        update: { amount_pence: amount, status: "FAILED" },
      });
      // Do not acknowledge the webhook while any supplier transfer is incomplete.
      // Stripe retries this event; successful transfers are skipped by their stored IDs,
      // and Stripe's idempotency key recovers a transfer created before a DB write failed.
      throw error;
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
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET]
    .filter((value): value is string => Boolean(value?.trim()));
  if (!secrets.length) return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature" }, { status: 400 });
  const body = await request.text();
  let event: Stripe.Event | undefined;
  for (const secret of secrets) {
    try {
      event = getStripe().webhooks.constructEvent(body, signature, secret);
      break;
    } catch {
      // Try the other configured endpoint secret without exposing signature details.
    }
  }
  if (!event) return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });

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
