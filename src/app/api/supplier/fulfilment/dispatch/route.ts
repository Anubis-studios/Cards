import { FulfilmentStatus, UserRole } from "@/generated/prisma/client";
import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, getSession } from "@/lib/auth";
import { sendDispatchEmail } from "@/lib/email";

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
  if (fulfilment.status !== FulfilmentStatus.PENDING && fulfilment.status !== FulfilmentStatus.READY_TO_DISPATCH && fulfilment.status !== FulfilmentStatus.PROCESSING) {
    return NextResponse.json({ error: "This fulfilment cannot be dispatched in its current state." }, { status: 409 });
  }

  const supplierGoodsValue = fulfilment.order.order_items.reduce((sum, item) => sum + item.unit_price_pence * item.quantity, 0);
  if (supplierGoodsValue >= 15000 && !parsed.data.insuredConfirmed) {
    return NextResponse.json({ error: "Confirm that the selected delivery service includes insurance for orders of £150 or more." }, { status: 400 });
  }
  if (supplierGoodsValue >= 2000 && !parsed.data.trackingNumber) {
    return NextResponse.json({ error: "Tracked delivery is required for orders of £20 or more." }, { status: 400 });
  }

  const updated = await prisma.fulfilmentOrders.update({
    where: { id: fulfilment.id },
    data: {
      status: FulfilmentStatus.DISPATCHED,
      carrier: parsed.data.carrier,
      tracking_number: parsed.data.trackingNumber,
      tracking_url: parsed.data.trackingUrl,
      insurance_confirmed: parsed.data.insuredConfirmed,
      dispatched_at: new Date(),
    },
  });
  let emailSent = false;
  try { emailSent = await sendDispatchEmail({ to: fulfilment.order.buyer.email, orderId: fulfilment.order_id, carrier: parsed.data.carrier, trackingNumber: parsed.data.trackingNumber, trackingUrl: parsed.data.trackingUrl }); } catch (error) { console.error("Dispatch email failed", error instanceof Error ? error.message : "unknown"); }
  return NextResponse.json({ fulfilment: updated, notice: emailSent ? "Dispatch recorded and buyer email sent." : "Dispatch recorded, but email delivery was not confirmed. Configure BREVO_API_KEY (preferred) or RESEND_API_KEY, plus EMAIL_FROM, and verify the sender address." });
}
