"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
    const result = await response.json(); setBusy(false);
    if (!response.ok) { setError(result.error || "Registration failed"); return; }
    router.push("/shop");
  }
  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5"><div className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-8"><Link href="/" className="text-sm text-violet-300">← Home</Link><h1 className="mt-6 text-3xl font-bold">Create your account</h1><p className="mt-2 text-sm text-slate-400">Buyer accounts can apply to become suppliers later.</p><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label><label className="block text-sm">Password<input name="password" type="password" minLength={12} autoComplete="new-password" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /><span className="mt-1 block text-xs text-slate-500">Use at least 12 characters.</span></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Creating account…" : "Create account"}</button></form><p className="mt-6 text-sm text-slate-400">Already registered? <Link href="/login" className="text-violet-300">Sign in</Link></p></div></main>;
}
