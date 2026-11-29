"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function RegisterPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const router = useRouter();

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim().toLowerCase();
    try {
      const { error: signUpError } = await authClient.signUp.email({
        email,
        name: email.split("@")[0] || "Cards Marketplace member",
        password: String(data.get("password")),
      });
      if (signUpError) {
        setError(signUpError.message || "Registration failed.");
        return;
      }
      setPendingEmail(email);
    } catch {
      setError("Registration is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const { error: verifyError } = await authClient.emailOtp.verifyEmail({
        email: pendingEmail,
        otp: String(data.get("otp")).trim(),
      });
      if (verifyError) {
        setError(verifyError.message || "That verification code could not be accepted.");
        return;
      }
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.user) {
        setError("Your email was verified, but your marketplace session could not be created. Please sign in.");
        return;
      }
      router.push(result.user.role === "ADMIN" ? "/admin" : result.user.role === "SUPPLIER" ? "/supplier" : "/shop");
      router.refresh();
    } catch {
      setError("Email verification is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5"><div className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-8"><Link href="/" className="text-sm text-violet-300">← Home</Link><h1 className="mt-6 text-3xl font-bold">{pendingEmail ? "Verify your email" : "Create your account"}</h1><p className="mt-2 text-sm text-slate-400">{pendingEmail ? `Enter the one-time code sent to ${pendingEmail}.` : "Buyer accounts can apply to become suppliers later."}</p>{pendingEmail ? <form onSubmit={verify} className="mt-7 space-y-4"><label className="block text-sm">Verification code<input name="otp" inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={8} required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3 tracking-[0.3em]" /></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Verifying…" : "Verify email"}</button><button type="button" onClick={() => setPendingEmail("")} className="w-full text-sm text-slate-400">Use a different email</button></form> : <form onSubmit={register} className="mt-7 space-y-4"><label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label><label className="block text-sm">Password<input name="password" type="password" minLength={12} autoComplete="new-password" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /><span className="mt-1 block text-xs text-slate-500">Use at least 12 characters.</span></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Creating account…" : "Create account"}</button></form>}<p className="mt-6 text-sm text-slate-400">Already registered? <Link href="/login" className="text-violet-300">Sign in</Link></p></div></main>;
}
