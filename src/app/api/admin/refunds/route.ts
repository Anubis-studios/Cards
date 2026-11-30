import { OrderStatus, UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  orderId: z.string().min(1),
  amountPence: z.number().int().positive(),
  requestKey: z.string().uuid(),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid refund request" }, { status: 400 });
  const input = parsed.data;
  const previous = await prisma.refundRecords.findUnique({ where: { idempotency_key: input.requestKey } });
  if (previous) {
    if (previous.order_id !== input.orderId || previous.amount_pence !== input.amountPence) {
      return NextResponse.json({ error: "Idempotency key was already used for a different refund request." }, { status: 409 });
    }
    return NextResponse.json({ success: true, refundId: previous.stripe_refund_id, amountPence: previous.amount_pence, duplicate: true });
  }

  const order = await prisma.orders.findUnique({ where: { id: input.orderId }, include: { refunds: true } });
  if (!order || !order.stripe_payment_intent_id) return NextResponse.json({ error: "Paid order not found" }, { status: 404 });
  if (order.status !== OrderStatus.PAID && order.status !== OrderStatus.PARTIALLY_REFUNDED) return NextResponse.json({ error: "Order is not refundable in its current state." }, { status: 409 });
  const alreadyRefunded = order.refunds.reduce((sum, item) => sum + item.amount_pence, 0);
  if (input.amountPence > order.total_buyer_pence - alreadyRefunded) return NextResponse.json({ error: "Refund exceeds the remaining refundable balance." }, { status: 400 });

  // This marketplace uses separate charges and independently-created supplier
  // transfers. The current refund workflow has no safe supplier allocation,
  // transfer-reversal retry or insufficient-balance recovery process. Fail closed
  // for every paid order until that workflow is implemented and tested.
  return NextResponse.json({
    error: "Refunds are temporarily disabled until supplier-transfer reversals and refund allocation are implemented.",
  }, { status: 409 });
}
