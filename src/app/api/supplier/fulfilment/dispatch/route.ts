import { FulfilmentStatus, UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";

const dispatchableStatuses = new Set<FulfilmentStatus>([
  FulfilmentStatus.PENDING,
  FulfilmentStatus.READY_TO_DISPATCH,
  FulfilmentStatus.PROCESSING,
]);

const schema = z.object({
  fulfilmentId: z.string().min(1),
  carrier: z.string().trim().min(2).max(60),
  trackingNumber: z.string().trim().min(4).max(120),
  trackingUrl: z.string().url().refine((value) => value.startsWith("https://"), "Tracking URL must use HTTPS"),
  insuredConfirmed: z.boolean().default(false),
});

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide carrier and valid tracking details." }, { status: 400 });

  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier || !supplier.is_active || supplier.onboarding_status !== "ACTIVE") return NextResponse.json({ error: "Active supplier account required" }, { status: 403 });
  const fulfilment = await prisma.fulfilmentOrders.findFirst({
    where: { id: parsed.data.fulfilmentId, supplier_id: supplier.id },
    include: { order: { include: { buyer: { select: { email: true } }, order_items: { where: { offer: { supplier_id: supplier.id } } } } } },
  });
  if (!fulfilment) return NextResponse.json({ error: "Fulfilment not found" }, { status: 404 });
  if (!dispatchableStatuses.has(fulfilment.status)) {
    return NextResponse.json({ error: "This fulfilment cannot be dispatched in its current state." }, { status: 409 });
  }

  const supplierGoodsValue = fulfilment.order.order_items.reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
  if (supplierGoodsValue >= 15000 && !parsed.data.insuredConfirmed) {
    return NextResponse.json({ error: "Confirm that the selected delivery service includes insurance for orders of £150 or more." }, { status: 400 });
  }
  if (supplierGoodsValue >= 2000 && !parsed.data.trackingNumber) {
    return NextResponse.json({ error: "Tracked delivery is required for orders of £20 or more." }, { status: 400 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Claim the state transition atomically. A concurrent request or a fulfilment
    // advanced by another process will update zero rows and cannot enqueue mail.
    const claimed = await tx.fulfilmentOrders.updateMany({
      where: {
        id: fulfilment.id,
        supplier_id: supplier.id,
        status: { in: [...dispatchableStatuses] },
      },
      data: {
        status: FulfilmentStatus.DISPATCHED,
        carrier: parsed.data.carrier,
        tracking_number: parsed.data.trackingNumber,
        tracking_url: parsed.data.trackingUrl,
        insurance_confirmed: parsed.data.insuredConfirmed,
        dispatched_at: new Date(),
      },
    });
    if (claimed.count !== 1) return null;

    const dispatched = await tx.fulfilmentOrders.findUniqueOrThrow({ where: { id: fulfilment.id } });
    await tx.dispatchEmailOutbox.upsert({
      where: { fulfilment_order_id: fulfilment.id },
      create: { fulfilment_order_id: fulfilment.id, status: "PENDING", attempts: 0, next_attempt_at: new Date() },
      update: { status: "PENDING", attempts: 0, next_attempt_at: new Date(), locked_until: null, last_error: null, sent_at: null },
    });
    return dispatched;
  });

  if (!updated) {
    return NextResponse.json({ error: "This fulfilment has already changed and cannot be dispatched again." }, { status: 409 });
  }
  return NextResponse.json({
    fulfilment: updated,
    notice: "Dispatch recorded. The buyer notification has been queued for background delivery; delivery is not confirmed yet.",
  });
}
