import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import SupplierPortal from "@/components/SupplierPortal";
import SignOutButton from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

export default async function SupplierPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== UserRole.SUPPLIER) redirect("/shop");
  let supplier = await prisma.suppliers.findUnique({ where: { user_id: session.id } });
  if (!supplier) redirect("/shop");

  // Reconcile Stripe's authoritative account state on portal visits. This also
  // repairs stale local flags if an account.updated webhook was missed.
  if (supplier.stripe_account_id) {
    try {
      const account = await getStripe().accounts.retrieve(supplier.stripe_account_id);
      if (account.metadata?.supplierId === supplier.id) {
        const stripeState = {
          stripe_charges_enabled: account.charges_enabled,
          stripe_payouts_enabled: account.payouts_enabled,
          stripe_details_submitted: account.details_submitted,
          stripe_transfers_enabled: account.capabilities?.transfers === "active",
        };
        if (
          supplier.stripe_charges_enabled !== stripeState.stripe_charges_enabled ||
          supplier.stripe_payouts_enabled !== stripeState.stripe_payouts_enabled ||
          supplier.stripe_details_submitted !== stripeState.stripe_details_submitted ||
          supplier.stripe_transfers_enabled !== stripeState.stripe_transfers_enabled
        ) {
          supplier = await prisma.suppliers.update({ where: { id: supplier.id }, data: stripeState });
        }
      }
    } catch (error) {
      console.error("Stripe supplier status reconciliation failed", {
        supplierId: supplier.id,
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  const [offers, fulfilments, transfers] = await Promise.all([
    prisma.supplierOffers.findMany({ where: { supplier_id: supplier.id }, orderBy: { updated_at: "desc" } }),
    prisma.fulfilmentOrders.findMany({
      where: { supplier_id: supplier.id, status: { in: ["PENDING", "PROCESSING", "READY_TO_DISPATCH"] } },
      include: { order: { include: { order_items: { where: { offer: { supplier_id: supplier.id } } } } } },
      orderBy: { created_at: "asc" },
    }),
    prisma.supplierTransfers.aggregate({ where: { supplier_id: supplier.id, status: "PAID" }, _sum: { amount_pence: true } }),
  ]);
  const portalFulfilments = fulfilments.map((f) => ({ id: f.id, status: f.status, order_id: f.order_id, order: { order_items: f.order.order_items.map((i) => ({ title: i.product_title_snapshot, quantity: i.quantity })) } }));
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 sm:px-8"><header className="mb-8 flex items-center justify-between border-b border-white/10 pb-5"><div><Link href="/" className="text-sm text-violet-300">← Storefront</Link><h1 className="mt-2 text-3xl font-bold">{supplier.business_name}</h1><p className="mt-1 text-sm text-slate-400">Supplier portal · {supplier.onboarding_status}</p></div><SignOutButton /></header><SupplierPortal supplier={supplier} offers={offers} fulfilments={portalFulfilments} netPayoutPence={transfers._sum.amount_pence || 0} /></main>;
}
