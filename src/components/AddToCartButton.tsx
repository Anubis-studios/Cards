"use client";

import { useState } from "react";
import { useCart } from "@/components/CartProvider";

export default function AddToCartButton({ offerId, title, pricePence }: { offerId: string; title: string; pricePence: number }) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  return <button onClick={() => { addItem({ offerId, title, pricePence }); setAdded(true); }} className="mt-4 w-full rounded-xl bg-violet-300 px-4 py-2.5 text-sm font-semibold text-slate-950">{added ? "Added to basket ✓" : "Add to basket"}</button>;
}
