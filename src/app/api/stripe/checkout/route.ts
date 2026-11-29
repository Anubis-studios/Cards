import { OrderStatus, UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";
import { calculateShippingPence } from "@/lib/shipping";

export const runtime = "nodejs";

const schema = z.object({
  checkoutKey: z.string().uuid(),
  items: z.array(z.object({ offerId: z.string().min(1), quantity: z.number().int().min(1).max(10) })).min(1).max(20),
  shippingAddress: z.object({
    name: z.string().trim().min(2).max(100),
    line1: z.string().trim().min(2).max(120),
    line2: z.string().trim().max(120).optional(),
    city: z.string().trim().min(2).max(80),
    postcode: z.string().trim().min(5).max(12),
    country: z.literal("GB"),
  }),
});

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.BUYER) return NextResponse.json({ error: "Buyer sign-in required" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid checkout details", details: parsed.error.flatten() }, { status: 400 });
  const input = parsed.data;
  const existing = await prisma.orders.findUnique({ where: { checkout_key: input.checkoutKey } });
  if (existing) {
    if (existing.buyer_id !== session.id) return NextResponse.json({ error: "Checkout key conflict" }, { status: 409 });
    if (existing.stripe_payment_intent_id) {
      const intent = await getStripe().paymentIntents.retrieve(existing.stripe_payment_intent_id);
      return NextResponse.json({ success: true, orderId: existing.id, paymentIntentId: intent.id, clientSecret: intent.client_secret, totalBuyerPence: existing.total_buyer_pence, platformMarkupPence: existing.platform_markup_pence });
    }
    return NextResponse.json({ error: "This checkout attempt could not be completed. Start a new checkout." }, { status: 409 });
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) quantities.set(item.offerId, (quantities.get(item.offerId) || 0) + item.quantity);
  const offers = await prisma.supplierOffers.findMany({
    where: { id: { in: [...quantities.keys()] }, is_active: true, supplier: { is_active: true, onboarding_status: "ACTIVE", stripe_transfers_enabled: true } },
    include: { supplier: true },
  });
  if (offers.length !== quantities.size) return NextResponse.json({ error: "One or more products are unavailable or their seller cannot receive transfers." }, { status: 409 });
  for (const offer of offers) {
    const qty = quantities.get(offer.id)!;
    if (offer.stock_quantity < qty) return NextResponse.json({ error: `Insufficient stock for ${offer.title}.` }, { status: 409 });
  }

  const supplierSubtotal = offers.reduce((sum, offer) => sum + offer.buyer_price_pence * quantities.get(offer.id)!, 0);
  const supplierCost = offers.reduce((sum, offer) => sum + offer.supplier_price_pence * quantities.get(offer.id)!, 0);
  const markup = supplierSubtotal - supplierCost;
  let shippingPence: number;
  try { shippingPence = calculateShippingPence(supplierSubtotal).amountPence; }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Shipping rates are not configured." }, { status: 503 }); }
  const total = supplierSubtotal + shippingPence;
  if (total < 50 || total > 10_000_000) return NextResponse.json({ error: "Checkout total is outside supported payment limits." }, { status: 400 });

  let order;
  try {
    order = await prisma.$transaction(async (tx) => {
      for (const offer of offers) {
        const changed = await tx.supplierOffers.updateMany({
          where: { id: offer.id, stock_quantity: { gte: quantities.get(offer.id)! }, is_active: true },
          data: { stock_quantity: { decrement: quantities.get(offer.id)! } },
        });
        if (changed.count !== 1) throw new Error("Stock changed during checkout. Please try again.");
      }
      const created = await tx.orders.create({
        data: {
          buyer_id: session.id,
          status: OrderStatus.PAYMENT_PROCESSING,
          total_buyer_pence: total,
          platform_markup_pence: markup,
          shipping_pence: shippingPence,
          shipping_address: input.shippingAddress,
          checkout_key: input.checkoutKey,
          transfer_group: undefined,
          order_items: { create: offers.map((offer) => ({
            offer_id: offer.id,
            quantity: quantities.get(offer.id)!,
            unit_price_pence: offer.buyer_price_pence,
            supplier_unit_price_pence: offer.supplier_price_pence,
            platform_markup_pence: offer.buyer_price_pence - offer.supplier_price_pence,
            product_title_snapshot: offer.title,
            condition_snapshot: offer.condition,
          })) },
          fulfilment_orders: { create: [...new Set(offers.map((offer) => offer.supplier_id))].map((supplier_id) => ({ supplier_id })) },
        },
      });
      return created;
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not reserve stock";
    return NextResponse.json({ error: message }, { status: 409 });
  }

  let intent;
  try {
    intent = await getStripe().paymentIntents.create({
      amount: total,
      currency: "gbp",
      automatic_payment_methods: { enabled: true },
      transfer_group: order.id,
      metadata: { orderId: order.id, buyerId: session.id, checkoutKey: input.checkoutKey },
      description: `Marketplace order ${order.id}`,
    }, { idempotencyKey: `cards-checkout-${input.checkoutKey}` });
  } catch {
    await prisma.$transaction(async (tx) => {
      await tx.orders.update({ where: { id: order.id }, data: { status: OrderStatus.FAILED } });
      for (const offer of offers) await tx.supplierOffers.update({ where: { id: offer.id }, data: { stock_quantity: { increment: quantities.get(offer.id)! } } });
    });
    return NextResponse.json({ error: "Payment provider could not create the payment. Stock has been released; please try again." }, { status: 502 });
  }

  try {
    await prisma.orders.update({ where: { id: order.id }, data: { stripe_payment_intent_id: intent.id, transfer_group: order.id } });
  } catch {
    // Do not release reserved stock after Stripe has created a PaymentIntent.
    // Its webhook is still able to reconcile the order through metadata.orderId.
    return NextResponse.json({ error: "Payment was prepared but order confirmation is delayed. Do not retry with a new basket; contact support with the order reference.", orderId: order.id }, { status: 503 });
  }
  return NextResponse.json({ success: true, orderId: order.id, paymentIntentId: intent.id, clientSecret: intent.client_secret, totalBuyerPence: total, platformMarkupPence: markup });
}
