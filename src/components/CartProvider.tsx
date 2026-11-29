"use client";

import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from "react";

export type CartItem = { offerId: string; title: string; pricePence: number; quantity: number };
type CartContextValue = { items: CartItem[]; addItem: (item: Omit<CartItem, "quantity">) => void; removeItem: (offerId: string) => void; setQuantity: (offerId: string, quantity: number) => void; clear: () => void };
const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "cards-marketplace-cart";

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    let savedItems: CartItem[] = [];
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        if (Array.isArray(parsed)) {
          savedItems = parsed.filter((item) => typeof item.offerId === "string" && Number.isInteger(item.quantity) && item.quantity > 0);
        }
      }
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
    }
    Promise.resolve().then(() => {
      if (mounted) {
        setItems(savedItems);
        setReady(true);
      }
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (ready) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch { /* basket remains available in memory */ }
    }
  }, [items, ready]);

  const value = useMemo<CartContextValue>(() => ({
    items,
    addItem: (item) => setItems((old) => {
      const found = old.find((x) => x.offerId === item.offerId);
      if (found) return old.map((x) => x.offerId === item.offerId ? { ...x, quantity: Math.min(10, x.quantity + 1) } : x);
      return [...old, { ...item, quantity: 1 }];
    }),
    removeItem: (offerId) => setItems((old) => old.filter((x) => x.offerId !== offerId)),
    setQuantity: (offerId, quantity) => setItems((old) => quantity <= 0 ? old.filter((x) => x.offerId !== offerId) : old.map((x) => x.offerId === offerId ? { ...x, quantity: Math.min(10, quantity) } : x)),
    clear: () => setItems([]),
  }), [items]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside CartProvider");
  return value;
}
