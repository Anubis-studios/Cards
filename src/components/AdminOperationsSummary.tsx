"use client";

import { useCallback, useEffect, useState } from "react";

type WorkerHeartbeat = { status: string; startedAt: string | null; completedAt: string | null; processed: number; succeeded: number; deferred: number; stale: boolean; attentionRequired: boolean };

type IntegrationReadiness = {
  neonAuth: { configured: boolean };
  dispatchEmail: { configured: boolean; provider: string | null };
  objectStorage: { configured: boolean };
  stripe: { configured: boolean; mode: string };
  shipping: { configured: boolean; standard: boolean; tracked: boolean; insured: boolean };
};

type Operations = {
  generatedAt: string;
  integrations: IntegrationReadiness;
  workers: { dispatchEmailOutbox: WorkerHeartbeat; stripeTransferRecovery: WorkerHeartbeat };
  dispatchEmailOutbox: { pending: number; failed: number; processing: number; dead: number; stalePending: number; expiredLease: number; attentionRequired: number };
  supplierTransfers: { pending: number; failed: number; processing: number; held: number; dead: number; stalePending: number; expiredLease: number; attentionRequired: number };
  orders: { paymentProcessing: number; paid: number; partiallyRefunded: number };
};

async function getOperations(): Promise<Operations> {
  const response = await fetch("/api/admin/operations", { cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 403 ? "Admin access is required to view operations." : "Could not load operational status.");
  return await response.json() as Operations;
}

function Metric({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
    <p className="text-xs text-slate-400">{label}</p>
    <p className={`mt-2 text-2xl font-semibold tabular-nums ${alert && value > 0 ? "text-amber-300" : "text-slate-100"}`}>{value}</p>
  </div>;
}

export default function AdminOperationsSummary() {
  const [data, setData] = useState<Operations | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getOperations());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load operational status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getOperations().then((result) => {
      if (!cancelled) setData(result);
    }).catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Could not load operational status.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  return <section aria-labelledby="operations-heading" className="mb-9 rounded-2xl border border-white/10 bg-white/[0.035] p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="operations-heading" className="text-xl font-semibold">Live operations</h2>
        <p className="mt-1 text-xs text-slate-400">Queue, lease and order aggregates · no customer or payment details</p></div>
      <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-50">{loading ? "Refreshing…" : "Refresh status"}</button>
    </div>
    {error && <p role="alert" className="mb-3 rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-200">{error}</p>}
    {loading && !data ? <p role="status" className="text-sm text-slate-400">Loading operational status…</p> : data ? <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Email pending" value={data.dispatchEmailOutbox.pending}/>
        <Metric label="Email failed / stale / dead" value={data.dispatchEmailOutbox.attentionRequired} alert/>
        <Metric label="Transfers pending" value={data.supplierTransfers.pending}/>
        <Metric label="Transfers failed / stale / dead" value={data.supplierTransfers.attentionRequired} alert/>
        <Metric label="Transfers on hold" value={data.supplierTransfers.held} alert/>
        <Metric label="Orders awaiting payment" value={data.orders.paymentProcessing}/>
        <Metric label="Paid orders" value={data.orders.paid}/>
        <Metric label="Partially refunded orders" value={data.orders.partiallyRefunded}/>
      </div>
      <div className="mt-5 border-t border-white/10 pt-4"><h3 className="mb-3 text-sm font-semibold">External service configuration</h3><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{([["Neon Auth connection", data.integrations.neonAuth.configured, "OTP email sender is configured separately in Neon Auth"], ["Dispatch email", data.integrations.dispatchEmail.configured, data.integrations.dispatchEmail.provider ?? "No email provider configured"], ["Object storage", data.integrations.objectStorage.configured, "S3-compatible bucket and credentials"], ["Stripe", data.integrations.stripe.configured, `Mode: ${data.integrations.stripe.mode}`], ["Shipping bands", data.integrations.shipping.configured, `Standard ${data.integrations.shipping.standard ? "✓" : "missing"} · Tracked ${data.integrations.shipping.tracked ? "✓" : "missing"} · Insured ${data.integrations.shipping.insured ? "✓" : "missing"}`]] as const).map(([label, configured, detail]) => <div key={label} className="rounded-xl border border-white/10 bg-slate-950/40 p-4"><div className="flex items-center justify-between gap-2"><p className="text-sm text-slate-200">{label}</p><span className={`text-xs ${configured ? "text-emerald-300" : "text-amber-300"}`}>{configured ? "Configured" : "Needs setup"}</span></div><p className="mt-2 text-xs text-slate-400">{detail}</p></div>)}</div></div>
      <div className="mt-5 border-t border-white/10 pt-4"><h3 className="mb-3 text-sm font-semibold">Automated worker heartbeats</h3><div className="grid gap-3 sm:grid-cols-2">{([["Dispatch email", data.workers.dispatchEmailOutbox], ["Supplier transfer recovery", data.workers.stripeTransferRecovery]] as const).map(([label, worker]) => <div key={label} className="rounded-xl border border-white/10 bg-slate-950/40 p-4"><div className="flex items-center justify-between gap-2"><p className="text-sm text-slate-200">{label}</p><span className={`text-xs ${worker.attentionRequired ? "text-amber-300" : "text-emerald-300"}`}>{worker.status}{worker.attentionRequired ? " · attention" : ""}</span></div><p className="mt-2 text-xs text-slate-400">Last completed: {worker.completedAt ? new Date(worker.completedAt).toLocaleString("en-GB") : "No completed run"}</p><p className="mt-1 text-xs text-slate-500">Processed {worker.processed} · succeeded {worker.succeeded} · deferred {worker.deferred}</p></div>)}</div></div>
      <p className="mt-3 text-right text-[11px] text-slate-500">Updated {new Date(data.generatedAt).toLocaleString("en-GB")}</p>
    </> : !error ? <p className="text-sm text-slate-400">No operational data available.</p> : null}
  </section>;
}
