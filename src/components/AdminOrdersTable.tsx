"use client";

import { useState } from "react";

type AdminOrder = {
  id: string; status: string; total_buyer_pence: number; created_at: Date; buyer: { email: string };
  order_items: { id: string; product_title_snapshot: string; quantity: number }[];
  refunds: { amount_pence: number }[];
  transfers: { id: string; amount_pence: number; status: string; supplier: { business_name: string } }[];
};

export default function AdminOrdersTable({ initial }: { initial: AdminOrder[] }) {
  const [orders, setOrders] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});
  async function refund(order: AdminOrder, amountPence: number) {
    setBusy(order.id); setMessage("");
    const response = await fetch("/api/admin/refunds", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.id, amountPence, requestKey: crypto.randomUUID(), reason: "Admin dashboard refund" }) });
    const data = await response.json(); setBusy("");
    if (!response.ok) { setMessage(data.error || "Refund failed"); return; }
    setMessage(`Refund ${data.refundId} created. Refresh to reconcile the order ledger.`);
  }
  async function releaseTransfer(orderId: string, transferId: string) {
    setBusy(transferId); setMessage("");
    const response = await fetch(`/api/admin/transfers/${transferId}/release`, { method: "POST" });
    const data = await response.json(); setBusy("");
    if (!response.ok) { setMessage(data.error || "Transfer release failed"); return; }
    setOrders((old) => old.map((order) => order.id === orderId ? { ...order, transfers: order.transfers.map((item) => item.id === transferId ? { ...item, status: "PAID" } : item) } : order));
    setMessage(`Supplier transfer ${data.transferId} released.`);
  }
  return <div className="space-y-4">{message && <p role="status" className="rounded-xl border border-white/10 p-3 text-sm">{message}</p>}{orders.map((order) => {
    const refunded = order.refunds.reduce((sum, item) => sum + item.amount_pence, 0);
    const remaining = order.total_buyer_pence - refunded;
    return <article key={order.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-semibold">Order {order.id.slice(0, 12)} · {order.status}</h3><p className="mt-1 text-xs text-slate-400">{order.buyer.email} · £{(order.total_buyer_pence / 100).toFixed(2)}</p></div><p className="text-xs text-slate-500">{new Date(order.created_at).toLocaleString("en-GB")}</p></div><div className="mt-3 text-sm text-slate-300">{order.order_items.map((item) => <p key={item.id}>{item.product_title_snapshot} × {item.quantity}</p>)}</div><div className="mt-4 flex flex-wrap items-center gap-2">{remaining > 0 && ["PAID","PARTIALLY_REFUNDED"].includes(order.status) && <><input aria-label="Refund amount in pounds" type="number" min="0.01" max={(remaining / 100).toFixed(2)} step="0.01" value={refundAmounts[order.id] ?? (remaining / 100).toFixed(2)} onChange={(event) => setRefundAmounts((old) => ({ ...old, [order.id]: event.target.value }))} className="w-28 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-xs" /><button disabled={busy === order.id} onClick={() => refund(order, Math.round(Number(refundAmounts[order.id] ?? (remaining / 100).toFixed(2)) * 100))} className="rounded-lg border border-red-300/30 px-3 py-2 text-xs text-red-200">Issue full / partial refund</button></>}</div>{order.transfers.length > 0 && <div className="mt-4 border-t border-white/10 pt-3"><p className="mb-2 text-xs font-semibold text-slate-400">Supplier transfers</p>{order.transfers.map((transfer) => <div key={transfer.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"><span>{transfer.supplier.business_name} · £{(transfer.amount_pence / 100).toFixed(2)} · {transfer.status}</span>{["HOLD","FAILED"].includes(transfer.status) && <button disabled={busy === transfer.id} onClick={() => releaseTransfer(order.id, transfer.id)} className="rounded-lg border border-white/15 px-3 py-1.5">Release / retry</button>}</div>)}</div>}</article>;
  })}</div>;
}
