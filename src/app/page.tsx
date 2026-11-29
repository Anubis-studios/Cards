import Link from "next/link";

const categories = [
  { name: "Pokémon TCG", detail: "Singles, graded cards and sealed products" },
  { name: "Magic: The Gathering", detail: "Singles, decks and sealed products" },
  { name: "Yu-Gi-Oh!", detail: "Singles, collections and accessories" },
  { name: "Disney Lorcana", detail: "Singles, sealed products and accessories" },
  { name: "Accessories", detail: "Sleeves, binders, deck boxes and more" },
];

export default function HomePage() {
  const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "Cards Marketplace";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-8 sm:px-8">
      <header className="flex items-center justify-between gap-4 border-b border-white/10 pb-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          {storeName}
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-5 text-sm text-slate-300">
          <Link className="transition hover:text-white" href="/shop">Shop</Link>
          <Link className="transition hover:text-white" href="/supplier/apply">Sell with us</Link><Link className="transition hover:text-white" href="/register">Join</Link><Link className="transition hover:text-white" href="/login">Sign in</Link><Link className="transition hover:text-white" href="/cart">Basket</Link>
        </nav>
      </header>

      <section className="grid flex-1 items-center gap-10 py-20 md:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.24em] text-violet-300">
            The trading card marketplace
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            Find your next favourite card.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">
            Discover trading cards, sealed products and accessories from independent sellers in one place.
          </p>
          <a
            href="#categories"
            className="mt-9 inline-flex rounded-xl bg-violet-300 px-6 py-3 font-semibold text-slate-950 transition hover:bg-violet-200"
          >
            Explore categories
          </a>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl shadow-violet-950/20">
          <p className="text-sm text-slate-400">Marketplace principles</p>
          <ul className="mt-5 space-y-4 text-sm leading-6 text-slate-200">
            <li>✓ Independent multi-vendor marketplace</li>
            <li>✓ Clear condition and product information</li>
            <li>✓ Prices handled in integer GBP pence</li>
            <li>✓ Supplier-managed fulfilment and tracking</li>
          </ul>
          <p className="mt-6 border-t border-white/10 pt-5 text-xs leading-5 text-slate-500">
            Catalogue, basket and checkout workflows are available when the database and payment settings are configured.
          </p>
        </div>
      </section>

      <section id="categories" className="border-t border-white/10 py-14">
        <div className="mb-7">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-violet-300">Browse</p>
          <h2 className="mt-2 text-2xl font-semibold">Shop by category</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <article key={category.name} className="rounded-2xl border border-white/10 bg-white/[0.035] p-6">
              <h3 className="font-semibold">{category.name}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{category.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="selling" className="mb-10 rounded-3xl border border-violet-300/20 bg-violet-300/[0.06] p-8">
        <h2 className="text-2xl font-semibold">Are you a card seller?</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
          Create an account to apply as a seller. Approved suppliers can manage stock, connect Stripe and dispatch orders.
        </p>
      </section>

      <footer className="border-t border-white/10 py-6 text-xs text-slate-500">
        {storeName}. Independent marketplace. Third-party game names are used for descriptive purposes only.
      </footer>
    </main>
  );
}
