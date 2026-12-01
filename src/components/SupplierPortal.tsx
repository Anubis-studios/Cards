"use client";

import { FormEvent, useState } from "react";

type Offer = { id: string; title: string; supplier_price_pence: number; buyer_price_pence: number; stock_quantity: number; is_active: boolean };
type Fulfilment = { id: string; status: string; order_id: string; order: { order_items: { title: string; quantity: number }[] } };
type Props = { supplier: { business_name: string; onboarding_status: string; is_active: boolean; stripe_account_id: string | null; stripe_transfers_enabled: boolean; stripe_payouts_enabled: boolean; payout_hold: boolean }; offers: Offer[]; fulfilments: Fulfilment[]; netPayoutPence: number };

export default function SupplierPortal({ supplier, offers, fulfilments, netPayoutPence }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function stripeOnboard() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/stripe/connect/onboard", { method: "POST" });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(
          typeof data.error === "string"
            ? data.error
            : "Stripe onboarding could not start. The marketplace's Stripe Connect setup may need activation. Please try again shortly."
        );
        return;
      }
      if (typeof data.url !== "string" || !data.url.startsWith("https://")) {
        setMessage("Stripe did not return a valid onboarding link. Please contact marketplace administration.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setMessage("Could not reach the Stripe onboarding service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function addOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      title: form.get("title"),
      productType: form.get("productType"),
      supplierPricePence: Math.round(Number(form.get("price")) * 100),
      stockQuantity: Number(form.get("stock")),
      condition: form.get("condition") || undefined,
    };
    const r = await fetch("/api/supplier/inventory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json(); setBusy(false);
    setMessage(r.ok ? "Inventory item created. Refresh to see it." : data.error || "Could not create inventory item.");
    if (r.ok) formElement.reset();
  }
  async function editOffer(event: FormEvent<HTMLFormElement>, offerId: string) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/supplier/inventory/${offerId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ supplierPricePence: Math.round(Number(form.get("price")) * 100), stockQuantity: Number(form.get("stock")), isActive: form.get("isActive") === "on" }) });
    const result = await response.json(); setBusy(false);
    if (!response.ok) { setMessage(result.error || "Inventory update failed."); return; }
    setMessage("Inventory updated. Refreshing…"); window.location.reload();
  }
  async function uploadCsv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const r = await fetch("/api/supplier/inventory/csv", { method: "POST", body: form });
    const data = await r.json(); setBusy(false);
    setMessage(r.ok ? `Imported ${data.imported} inventory rows.` : data.error || "CSV import failed.");
  }
  async function uploadPhoto(offerId: string, file: File) {
    setBusy(true); setMessage("");
    try {
      const presign = await fetch("/api/supplier/inventory/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offerId, contentType: file.type, size: file.size }) });
      const signed = await presign.json();
      if (!presign.ok) throw new Error(signed.error || "Could not prepare image upload.");
      const uploaded = await fetch(signed.uploadUrl, { method: "PUT", headers: signed.headers, body: file });
      if (!uploaded.ok) throw new Error("Image upload failed. Check your storage CORS configuration.");
      const attached = await fetch("/api/supplier/inventory/photo/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offerId, publicUrl: signed.publicUrl }) });
      const result = await attached.json();
      if (!attached.ok) throw new Error(result.error || "Could not attach image.");
      setMessage("Product photo uploaded and attached.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Photo upload failed."); }
    finally { setBusy(false); }
  }
  async function dispatch(event: FormEvent<HTMLFormElement>, fulfilmentId: string) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const r = await fetch("/api/supplier/fulfilment/dispatch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fulfilmentId, carrier: form.get("carrier"), trackingNumber: form.get("trackingNumber"), trackingUrl: form.get("trackingUrl"), insuredConfirmed: form.get("insuredConfirmed") === "on" }) });
    const data = await r.json(); setBusy(false);
    setMessage(r.ok ? data.notice : data.error || "Could not record dispatch.");
  }

  return <div className="space-y-8">
    {message && <p role="status" className="rounded-xl border border-violet-300/20 bg-violet-300/5 p-3 text-sm text-violet-100">{message}</p>}
    <section className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs text-slate-400">Supplier transfers issued</p><p className="mt-2 text-2xl font-bold">£{(netPayoutPence / 100).toFixed(2)}</p></div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs text-slate-400">Inventory offers</p><p className="mt-2 text-2xl font-bold">{offers.length}</p></div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs text-slate-400">Fulfilments awaiting dispatch</p><p className="mt-2 text-2xl font-bold">{fulfilments.length}</p></div>
    </section>
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-lg font-semibold">Stripe payouts</h2><p className="mt-1 text-sm text-slate-400">{supplier.stripe_transfers_enabled && supplier.stripe_payouts_enabled ? "Stripe transfers and payouts are enabled." : supplier.stripe_transfers_enabled ? "Transfers are enabled; finish any outstanding payout setup." : "Complete Stripe identity and bank verification to receive payouts."}</p></div><button disabled={busy || supplier.payout_hold || (supplier.stripe_transfers_enabled && supplier.stripe_payouts_enabled)} onClick={stripeOnboard} className="rounded-xl bg-violet-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">{supplier.stripe_transfers_enabled && supplier.stripe_payouts_enabled ? "Stripe connected" : supplier.stripe_account_id ? "Continue Stripe setup" : "Connect Stripe"}</button></div>
      {supplier.payout_hold && <p className="mt-3 text-sm text-amber-300">Payouts are currently on hold. Contact marketplace administration.</p>}
      {!supplier.is_active && <p className="mt-3 text-sm text-amber-300">Your seller profile is awaiting marketplace approval. Offers will not be visible until approved.</p>}
    </section>
    <section className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={addOffer} className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
        <h2 className="text-lg font-semibold">Add inventory</h2>
        <input name="title" required minLength={2} maxLength={180} placeholder="Product title" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" />
        <select name="productType" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3"><option value="SINGLE">Single</option><option value="GRADED_SLAB">Graded slab</option><option value="SEALED">Sealed</option><option value="ACCESSORY">Accessory</option></select>
        <div className="grid grid-cols-2 gap-3"><input name="price" type="number" min="0.01" step="0.01" required placeholder="Supplier price (£)" className="min-w-0 rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /><input name="stock" type="number" min="0" max="100000" required placeholder="Stock quantity" className="min-w-0 rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></div>
        <select name="condition" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3"><option value="">Condition (if applicable)</option><option value="NM">Near Mint</option><option value="LP">Lightly Played</option><option value="MP">Moderately Played</option><option value="HP">Heavily Played</option><option value="DMG">Damaged</option></select>
        <p className="text-xs text-slate-500">Buyer price is calculated automatically using the 13% markup.</p>
        <button disabled={busy} className="rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">Add offer</button>
      </form>
      <form onSubmit={uploadCsv} className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
        <h2 className="text-lg font-semibold">Import CSV inventory</h2>
        <p className="text-sm text-slate-400">Up to 1,000 rows and 2 MB. Required columns: sku, title, product_type, supplier_price_gbp, stock_quantity.</p>
        <input name="file" type="file" accept=".csv,text/csv" required className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
        <button disabled={busy} className="rounded-xl border border-white/15 px-5 py-3 font-semibold disabled:opacity-50">Import inventory</button>
      </form>
    </section>
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
      <h2 className="text-lg font-semibold">Dispatch queue</h2>
      {fulfilments.length === 0 ? <p className="mt-4 text-sm text-slate-400">No fulfilments currently awaiting dispatch.</p> : <div className="mt-4 space-y-4">{fulfilments.map((f) => <form key={f.id} onSubmit={(event) => dispatch(event, f.id)} className="rounded-xl border border-white/10 p-4"><p className="text-sm font-semibold">Order {f.order_id.slice(0, 10)} · {f.status}</p><p className="mt-1 text-xs text-slate-400">{f.order.order_items.map((item) => `${item.title} × ${item.quantity}`).join(", ")}</p><div className="mt-3 grid gap-2 sm:grid-cols-3"><input name="carrier" required placeholder="Carrier / service" className="min-w-0 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm" /><input name="trackingNumber" required placeholder="Tracking number" className="min-w-0 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm" /><input name="trackingUrl" type="url" required placeholder="https://tracking…" className="min-w-0 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm" /></div><label className="mt-3 flex items-center gap-2 text-xs text-slate-400"><input name="insuredConfirmed" type="checkbox" /> I confirm this service includes insurance where required for orders £150+.</label><button disabled={busy} className="mt-3 rounded-lg bg-violet-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">Mark dispatched</button></form>)}</div>}
    </section>
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"><h2 className="text-lg font-semibold">Your offers</h2><div className="mt-4 space-y-2">{offers.map((offer) => <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 py-3 text-sm"><div><p className="font-medium">{offer.title}</p><p className="text-xs text-slate-500">{offer.stock_quantity} in stock · {offer.is_active ? "Active" : "Hidden"}</p><label className="mt-2 block text-xs text-slate-400">Add photo <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPhoto(offer.id, file); }} className="mt-1 block w-full text-xs" /></label></div><form onSubmit={(event) => editOffer(event, offer.id)} className="flex flex-wrap items-center gap-2"><input name="price" type="number" min="0.01" step="0.01" defaultValue={(offer.supplier_price_pence / 100).toFixed(2)} aria-label="Supplier price in pounds" className="w-24 rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs" /><input name="stock" type="number" min="0" max="100000" defaultValue={offer.stock_quantity} aria-label="Stock quantity" className="w-20 rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs" /><label className="flex items-center gap-1 text-xs text-slate-400"><input name="isActive" type="checkbox" defaultChecked={offer.is_active} /> Active</label><button disabled={busy} className="rounded-lg border border-white/15 px-2 py-1.5 text-xs">Save</button><p className="w-full text-right text-xs text-slate-500">Buyer £{(offer.buyer_price_pence / 100).toFixed(2)}</p></form></div>)}</div></section>
  </div>;
}
