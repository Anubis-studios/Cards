import Link from "next/link";

export default async function CheckoutCompletePage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const params = await searchParams;
  return <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-violet-300">Payment submitted</p><h1 className="mt-3 text-4xl font-bold">Thank you for your order.</h1><p className="mt-4 leading-7 text-slate-300">Your payment confirmation and supplier fulfilment updates are processed securely. Check your account for the latest order status.</p>{params.order && <p className="mt-5 text-xs text-slate-500">Order reference: {params.order}</p>}<Link href="/shop" className="mt-8 inline-flex rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950">Continue shopping</Link></main>;
}
