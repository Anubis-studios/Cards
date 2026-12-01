"use client";

import Link from "next/link";
import { useCart } from "@/components/CartProvider";

export default function CartPage() {
  const { items, removeItem, setQuantity } = useCart();
  const subtotal = items.reduce((sum, item) => sum + item.pricePence * item.quantity, 0);
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-10"><Link href="/shop" className="text-sm text-violet-300">← Continue shopping</Link><h1 className="mt-5 text-3xl font-bold">Your basket</h1>{items.length === 0 ? <p className="mt-8 text-slate-400">Your basket is empty.</p> : <><div className="mt-8 space-y-3">{items.map((item) => <article key={item.offerId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div><h2 className="font-semibold">{item.title}</h2><p className="mt-1 text-sm text-slate-400">£{(item.pricePence / 100).toFixed(2)} each</p></div><div className="flex items-center gap-3"><input aria-label={`Quantity for ${item.title}`} type="number" min="1" max="10" value={item.quantity} onChange={(event) => setQuantity(item.offerId, Number(event.target.value))} className="w-16 rounded-lg border border-white/10 bg-slate-900 px-2 py-2" /><button onClick={() => removeItem(item.offerId)} className="text-sm text-red-300">Remove</button></div></article>)}</div><div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5"><span className="text-slate-400">Items subtotal</span><strong className="text-2xl">£{(subtotal / 100).toFixed(2)}</strong></div><p className="mt-2 text-xs text-slate-500">Shipping is calculated at checkout using the configured standard, tracked or insured UK delivery band.</p><Link href="/checkout" className="mt-6 block rounded-xl bg-violet-300 px-5 py-3 text-center font-semibold text-slate-950">Continue to secure checkout</Link></>}</main>;
}
