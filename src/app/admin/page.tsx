import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AdminSupplierTable from "@/components/AdminSupplierTable";
import AdminOrdersTable from "@/components/AdminOrdersTable";
import AdminOperationsSummary from "@/components/AdminOperationsSummary";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== UserRole.ADMIN) redirect("/shop");
  const [suppliers, orders, refunds, heldTransfers, recentOrders] = await Promise.all([
    prisma.suppliers.findMany({ include: { user: { select: { email: true } }, _count: { select: { offers: true, fulfilment_orders: true } } }, orderBy: { created_at: "desc" } }),
    prisma.orders.count(),
    prisma.refundRecords.count(),
    prisma.supplierTransfers.count({ where: { status: { in: ["HOLD", "FAILED"] } } }),
    prisma.orders.findMany({ include: { buyer: { select: { email: true } }, order_items: true, refunds: true, transfers: { include: { supplier: { select: { business_name: true } } } } }, orderBy: { created_at: "desc" }, take: 50 }),
  ]);
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 sm:px-8"><header className="mb-9 flex items-center justify-between border-b border-white/10 pb-5"><div><Link href="/" className="text-sm text-violet-300">← Storefront</Link><h1 className="mt-2 text-3xl font-bold">Marketplace administration</h1></div><p className="text-sm text-slate-400">{session.email}</p></header><AdminOperationsSummary /><section className="mb-9 grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs text-slate-400">Suppliers</p><p className="mt-2 text-2xl font-bold">{suppliers.length}</p></div><div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs text-slate-400">Orders</p><p className="mt-2 text-2xl font-bold">{orders}</p></div><div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs text-slate-400">Refunds · held/failed transfers</p><p className="mt-2 text-2xl font-bold">{refunds} · {heldTransfers}</p></div></section><h2 className="mb-4 text-xl font-semibold">Supplier approvals and payout controls</h2><AdminSupplierTable initial={suppliers} /><h2 className="mb-4 mt-10 text-xl font-semibold">Recent orders, refunds and transfers</h2><AdminOrdersTable initial={recentOrders} /><p className="mt-8 text-xs leading-5 text-slate-500">Use the authenticated admin refund and transfer-release APIs for financial actions. Maintain a written audit trail for disputes, counterfeit reports and supplier verification.</p></main>;
}
