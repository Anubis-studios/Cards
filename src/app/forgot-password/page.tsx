"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error: requestError } = await authClient.forgetPassword.emailOtp({ email });
      if (requestError) {
        setError(requestError.message || "Unable to request a reset code.");
        return;
      }
      setSent(true);
      setMessage("If an account exists for that address, a reset code has been sent.");
    } catch {
      setError("Password reset is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const { error: resetError } = await authClient.emailOtp.resetPassword({
        email,
        otp: String(data.get("otp")).trim(),
        password: String(data.get("password")),
      });
      if (resetError) {
        setError(resetError.message || "The reset code or new password was not accepted.");
        return;
      }
      router.push("/login?reset=success");
    } catch {
      setError("Password reset is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5"><div className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-8"><Link href="/login" className="text-sm text-violet-300">← Back to sign in</Link><h1 className="mt-6 text-3xl font-bold">Reset password</h1><p className="mt-2 text-sm text-slate-400">We’ll email you a one-time password reset code.</p>{!sent ? <form onSubmit={requestCode} className="mt-7 space-y-4"><label className="block text-sm">Email<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value.trim().toLowerCase())} className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Sending…" : "Send reset code"}</button></form> : <form onSubmit={reset} className="mt-7 space-y-4"><p className="text-sm text-slate-400">{message}</p><label className="block text-sm">Verification code<input name="otp" inputMode="numeric" autoComplete="one-time-code" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3 tracking-[0.3em]" /></label><label className="block text-sm">New password<input name="password" type="password" minLength={12} autoComplete="new-password" required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" /></label>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Updating…" : "Reset password"}</button></form>}</div></main>;
}
