"use client";

import { FormEvent, useRef, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/components/CartProvider";

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)
  : null;

function PaymentForm({ orderId, onMessage, onPaid }: { orderId: string; onMessage: (message: string) => void; onPaid: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    onMessage("");
    try {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: `${window.location.origin}/checkout/complete?order=${encodeURIComponent(orderId)}` },
        redirect: "if_required",
      });
      if (result.error) {
        onMessage(result.error.message || "Payment could not be completed.");
        return;
      }
      if (result.paymentIntent?.status === "succeeded" || result.paymentIntent?.status === "processing") {
        onPaid();
        router.push(`/checkout/complete?order=${encodeURIComponent(orderId)}`);
      }
    } catch {
      onMessage("Payment confirmation could not be completed. Check your order status before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={pay} className="mt-6 space-y-5">
      <PaymentElement />
      <button disabled={!stripe || busy} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">
        {busy ? "Processing…" : "Pay securely"}
      </button>
    </form>
  );
}

export default function CheckoutClient() {
  const { items, clear } = useCart();
  const router = useRouter();
  const [clientSecret, setClientSecret] = useState("");
  const [orderId, setOrderId] = useState("");
  const [totalBuyerPence, setTotalBuyerPence] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const checkoutAttemptRef = useRef<{ body: string } | null>(null);
  const subtotal = items.reduce((sum, item) => sum + item.pricePence * item.quantity, 0);

  async function createPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    // Retain both the idempotency key and exact payload across ambiguous
    // network failures. A retry must not silently change the order or address.
    let checkoutAttempt = checkoutAttemptRef.current;
    if (!checkoutAttempt) {
      const checkoutKey = crypto.randomUUID();
      checkoutAttempt = {
        body: JSON.stringify({
          checkoutKey,
          items: items.map((item) => ({ offerId: item.offerId, quantity: item.quantity })),
          shippingAddress: {
            name: form.get("name"),
            line1: form.get("line1"),
            line2: form.get("line2") || undefined,
            city: form.get("city"),
            postcode: form.get("postcode"),
            country: "GB",
          },
        }),
      };
      checkoutAttemptRef.current = checkoutAttempt;
    }
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: checkoutAttempt.body,
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.push("/login?next=/checkout");
        return;
      }
      if (!response.ok) {
        setMessage(data.error || "Unable to start checkout.");
        // These responses occur before an order is created, or after the API
        // marks the attempt FAILED and releases stock. A new attempt is safe.
        const error = typeof data.error === "string" ? data.error : "";
        if (
          response.status === 400 ||
          response.status === 502 ||
          (response.status === 409 && /unavailable|insufficient stock|stock changed/i.test(error))
        ) {
          checkoutAttemptRef.current = null;
        }
        return;
      }
      checkoutAttemptRef.current = null;
      setOrderId(data.orderId);
      setTotalBuyerPence(data.totalBuyerPence);
      setClientSecret(data.clientSecret || "");
    } catch {
      // Retain the key: the server may have created the order/PaymentIntent
      // even though this browser did not receive the response.
      setMessage("Connection interrupted. Retry this same checkout attempt; it will not create a duplicate payment.");
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0 && !clientSecret) {
    return <main className="mx-auto max-w-2xl px-5 py-10"><h1 className="text-3xl font-bold">Checkout</h1><p className="mt-5 text-slate-400">Your basket is empty.</p><Link href="/shop" className="mt-5 inline-block text-violet-300">Browse products</Link></main>;
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-10">
      <Link href="/cart" className="text-sm text-violet-300">← Back to basket</Link>
      <h1 className="mt-5 text-3xl font-bold">Secure checkout</h1>
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <div className="flex justify-between"><span className="text-slate-400">Items</span><span>£{(subtotal / 100).toFixed(2)}</span></div>
        <div className="mt-2 flex justify-between"><span className="text-slate-400">Shipping</span><span>{totalBuyerPence === null ? "Calculated at checkout" : `£${((totalBuyerPence - subtotal) / 100).toFixed(2)}`}</span></div>
        <div className="mt-4 flex justify-between border-t border-white/10 pt-4 text-lg font-semibold"><span>Total</span><span>{totalBuyerPence === null ? "Calculated after address" : `£${(totalBuyerPence / 100).toFixed(2)}`}</span></div>
      </div>
      {!clientSecret ? (
        <form onSubmit={createPayment} className="mt-7 space-y-4">
          <h2 className="text-xl font-semibold">Delivery address</h2>
          <input name="name" required placeholder="Full name" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" />
          <input name="line1" required placeholder="Address line 1" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" />
          <input name="line2" placeholder="Address line 2 (optional)" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3" />
          <div className="grid grid-cols-2 gap-3">
            <input name="city" required placeholder="Town / city" className="min-w-0 rounded-xl border border-white/10 bg-slate-900 px-4 py-3" />
            <input name="postcode" required placeholder="Postcode" className="min-w-0 rounded-xl border border-white/10 bg-slate-900 px-4 py-3" />
          </div>
          <p className="text-xs text-slate-500">UK delivery only. Shipping is calculated server-side using the configured standard, tracked and insured rates.</p>
          <button disabled={busy || !stripePromise} className="w-full rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50">{busy ? "Preparing payment…" : "Continue to payment"}</button>
          {!stripePromise && <p className="text-sm text-amber-300">Stripe publishable key is not configured.</p>}
        </form>
      ) : (
        <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: "night" } }}>
          <PaymentForm orderId={orderId} onMessage={setMessage} onPaid={clear} />
        </Elements>
      )}
      {message && <p role="alert" className="mt-4 text-sm text-red-300">{message}</p>}
    </main>
  );
}
