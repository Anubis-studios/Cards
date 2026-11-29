"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function signOut() {
    setBusy(true);
    try {
      await authClient.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return <button type="button" onClick={signOut} disabled={busy} className="text-sm text-slate-400 disabled:opacity-50">{busy ? "Signing out…" : "Sign out"}</button>;
}
