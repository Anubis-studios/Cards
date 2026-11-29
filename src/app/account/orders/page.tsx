import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AccountOrdersPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const orders = await prisma.orders.findMany({
    where: { buyer_id: session.id },
    include: { order_items: true, fulfilment_orders: true, refunds: true },
    orderBy: { created_at: "desc" },
    take: 50,
  });
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-10"><Link href="/shop" className="text-sm text-violet-300">← Shop</Link><h1 className="mt-5 text-3xl font-bold">Your orders</h1>{orders.length === 0 ? <p className="mt-8 text-slate-400">You have not placed an order yet.</p> : <div className="mt-8 space-y-4">{orders.map((order) => <article key={order.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold">Order {order.id.slice(0, 12)}</h2><p className="mt-1 text-xs text-slate-500">{order.created_at.toLocaleString("en-GB")}</p></div><span className="text-sm text-violet-300">{order.status}</span></div><div className="mt-4 space-y-2 text-sm text-slate-300">{order.order_items.map((item) => <p key={item.id}>{item.product_title_snapshot} × {item.quantity}</p>)}</div><div className="mt-4 flex justify-between border-t border-white/10 pt-4"><span className="text-sm text-slate-400">Total</span><strong>£{(order.total_buyer_pence / 100).toFixed(2)}</strong></div><div className="mt-3 text-xs text-slate-500">Fulfilment: {order.fulfilment_orders.map((f) => f.status).join(", ") || "Pending"}</div>{order.refunds.length > 0 && <p className="mt-2 text-xs text-slate-400">Refunded: £{(order.refunds.reduce((sum, refund) => sum + refund.amount_pence, 0) / 100).toFixed(2)}</p>}</article>)}</div>}</main>;
}
