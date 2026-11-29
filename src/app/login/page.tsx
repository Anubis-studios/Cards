"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) { setError(result.error || "Sign in failed"); return; }
    router.push(result.user.role === "ADMIN" ? "/admin" : result.user.role === "SUPPLIER" ? "/supplier" : "/shop");
  }
  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5"><div className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-8"><Link href="/" className="text-sm text-violet-300">← Home</Link><h1 className="mt-6 text-3xl font-bold">Welcome back</h1><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label><label className="block text-sm">Password<input name="password" type="password" autoComplete="current-password" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button></form><p className="mt-6 text-sm text-slate-400">New here? <Link href="/register" className="text-violet-300">Create an account</Link></p></div></main>;
}
