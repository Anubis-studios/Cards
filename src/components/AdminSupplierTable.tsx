"use client";

import { useState } from "react";

type Supplier = { id: string; business_name: string; onboarding_status: string; is_active: boolean; payout_hold: boolean; stripe_transfers_enabled: boolean; user: { email: string }; _count: { offers: number; fulfilment_orders: number } };

export default function AdminSupplierTable({ initial }: { initial: Supplier[] }) {
  const [suppliers, setSuppliers] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  async function action(id: string, action: string) {
    setBusy(id); setMessage("");
    const response = await fetch(`/api/admin/suppliers/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    const data = await response.json(); setBusy("");
    if (!response.ok) { setMessage(data.error || "Action failed"); return; }
    setSuppliers((old) => old.map((item) => item.id === id ? { ...item, ...data.supplier } : item));
    setMessage(`Updated ${data.supplier.business_name}.`);
  }
  return <div className="space-y-4">{message && <p role="status" className="rounded-xl border border-white/10 p-3 text-sm">{message}</p>}{suppliers.length === 0 ? <p className="text-sm text-slate-400">No supplier applications yet.</p> : suppliers.map((supplier) => <article key={supplier.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-semibold">{supplier.business_name}</h2><p className="mt-1 text-sm text-slate-400">{supplier.user.email} · {supplier.onboarding_status}</p><p className="mt-2 text-xs text-slate-500">{supplier._count.offers} offers · {supplier._count.fulfilment_orders} fulfilments · Stripe transfers {supplier.stripe_transfers_enabled ? "active" : "not active"}</p>{supplier.payout_hold && <p className="mt-2 text-xs text-amber-300">Payouts on hold</p>}</div><div className="flex flex-wrap gap-2">{!supplier.is_active && <button disabled={busy === supplier.id} onClick={() => action(supplier.id,"APPROVE")} className="rounded-lg bg-violet-300 px-3 py-2 text-xs font-semibold text-slate-950">Approve</button>}{supplier.is_active && <button disabled={busy === supplier.id} onClick={() => action(supplier.id,"DISABLE")} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Disable</button>}{supplier.payout_hold ? <button disabled={busy === supplier.id} onClick={() => action(supplier.id,"RELEASE_PAYOUTS")} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Release payout hold</button> : <button disabled={busy === supplier.id} onClick={() => action(supplier.id,"HOLD_PAYOUTS")} className="rounded-lg border border-amber-300/30 px-3 py-2 text-xs text-amber-200">Hold payouts</button>}</div></div></article>)}</div>;
}
