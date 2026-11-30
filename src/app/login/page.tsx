"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { getSafeInternalPath } from "@/lib/navigation";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const { error: signInError } = await authClient.signIn.email({
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      if (signInError) {
        setError(signInError.message || "Invalid email or password.");
        return;
      }
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.user) {
        setError("Your email must be verified before you can access the marketplace.");
        return;
      }
      const destination = new URLSearchParams(window.location.search).get("next");
      const safeDestination = getSafeInternalPath(destination, window.location.origin);
      router.push(safeDestination || (result.user.role === "ADMIN" ? "/admin" : result.user.role === "SUPPLIER" ? "/supplier" : "/shop"));
      router.refresh();
    } catch {
      setError("Sign in is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5"><div className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-8"><Link href="/" className="text-sm text-violet-300">← Home</Link><h1 className="mt-6 text-3xl font-bold">Welcome back</h1><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label><label className="block text-sm">Password<input name="password" type="password" autoComplete="current-password" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button></form><p className="mt-4 text-sm"><Link href="/forgot-password" className="text-violet-300">Forgot your password?</Link></p><p className="mt-6 text-sm text-slate-400">New here? <Link href="/register" className="text-violet-300">Create an account</Link></p></div></main>;
}
