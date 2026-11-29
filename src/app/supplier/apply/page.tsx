"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function SupplierApplyPage() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    const response = await fetch("/api/suppliers/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ businessName: data.get("businessName"), slug: data.get("slug") }) });
    const result = await response.json(); setBusy(false);
    if (response.status === 401) { router.push("/login?next=/supplier/apply"); return; }
    if (!response.ok) { setMessage(result.error || "Application could not be submitted."); return; }
    router.push("/supplier");
  }
  return <main className="mx-auto flex min-h-screen max-w-xl items-center px-5"><section className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-8"><Link href="/" className="text-sm text-violet-300">← Storefront</Link><p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-violet-300">Seller programme</p><h1 className="mt-2 text-3xl font-bold">Apply to sell</h1><p className="mt-3 text-sm leading-6 text-slate-400">Supplier applications are reviewed by marketplace administration. Approval is not automatic and does not replace business identity checks or Stripe verification.</p><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm">Business / trading name<input name="businessName" required minLength={2} maxLength={120} className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label><label className="block text-sm">Store URL slug<input name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} placeholder="my-card-store" className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label>{message && <p role="alert" className="text-sm text-red-300">{message}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Submitting…" : "Submit supplier application"}</button></form></section></main>;
}
