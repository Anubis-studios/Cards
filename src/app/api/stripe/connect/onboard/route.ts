import { UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, assertSameOrigin } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPPLIER) return NextResponse.json({ error: "Supplier access required" }, { status: 403 });
  const supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id }, include: { user: true } });
  if (!supplier) return NextResponse.json({ error: "Supplier profile not found" }, { status: 404 });
  const baseUrl = process.env.APP_URL;
  if (!baseUrl) return NextResponse.json({ error: "APP_URL is not configured" }, { status: 503 });

  const stripe = getStripe();
  let accountId = supplier.stripe_account_id;
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: "express",
      country: "GB",
      email: supplier.user.email,
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      metadata: { supplierId: supplier.id },
    }, { idempotencyKey: `connect-account-${supplier.id}` });
    accountId = account.id;
    await prisma.suppliers.update({ where: { id: supplier.id }, data: { stripe_account_id: accountId } });
  }

  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${baseUrl}/supplier/payouts?refresh=1`,
    return_url: `${baseUrl}/supplier/payouts?connected=1`,
    type: "account_onboarding",
  });
  return NextResponse.json({ url: link.url });
}
