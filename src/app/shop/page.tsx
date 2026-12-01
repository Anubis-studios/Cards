import Link from "next/link";
import { Prisma, ProductType, TCGGame } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import AddToCartButton from "@/components/AddToCartButton";

export const dynamic = "force-dynamic";

type ShopProduct = Prisma.SupplierOffersGetPayload<{ include: { master_card: true; supplier: { select: { business_name: true; slug: true } } } }>;

const labels: Record<TCGGame, string> = {
  POKEMON: "Pokémon TCG",
  MAGIC_THE_GATHERING: "Magic: The Gathering",
  YUGIOH: "Yu-Gi-Oh!",
  DISNEY_LORCANA: "Disney Lorcana",
};

export default async function ShopPage({ searchParams }: { searchParams: Promise<{ q?: string; game?: string; type?: string }> }) {
  const params = await searchParams;
  const game = Object.values(TCGGame).includes(params.game as TCGGame) ? params.game as TCGGame : undefined;
  const type = Object.values(ProductType).includes(params.type as ProductType) ? params.type as ProductType : undefined;
  const q = (params.q || "").trim().slice(0, 100);
  let products: ShopProduct[] = [];
  let unavailable = false;
  try {
    products = await prisma.supplierOffers.findMany({
      where: {
        is_active: true, stock_quantity: { gt: 0 },
        supplier: { is_active: true, onboarding_status: "ACTIVE" },
        ...(game ? { master_card: { tcg_game: game } } : {}),
        ...(type ? { product_type: type } : {}),
        ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
      },
      include: { master_card: true, supplier: { select: { business_name: true, slug: true } } },
      orderBy: { created_at: "desc" },
      take: 60,
    });
  } catch { unavailable = true; }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 sm:px-8">
      <header className="flex items-center justify-between border-b border-white/10 pb-5">
        <Link href="/" className="text-xl font-semibold">{process.env.NEXT_PUBLIC_STORE_NAME || "Cards Marketplace"}</Link>
        <Link href="/cart" className="text-sm text-violet-300">Basket</Link>
      </header>
      <div className="py-10">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-violet-300">Marketplace</p>
        <h1 className="mt-2 text-4xl font-bold">Shop trading cards</h1>
        <form className="mt-7 grid gap-3 sm:grid-cols-[1fr_220px_180px_auto]">
          <input name="q" defaultValue={q} placeholder="Search cards and products" className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 outline-none focus:border-violet-300" />
          <select name="game" defaultValue={game || ""} className="rounded-xl border border-white/10 bg-slate-900 px-4 py-3">
            <option value="">All games</option>
            {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select name="type" defaultValue={type || ""} className="rounded-xl border border-white/10 bg-slate-900 px-4 py-3">
            <option value="">All product types</option>
            {Object.values(ProductType).map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </select>
          <button className="rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950">Search</button>
        </form>
        {unavailable ? <p className="mt-10 rounded-xl border border-amber-400/20 bg-amber-400/5 p-5 text-amber-200">The catalogue database is not connected yet. Configure DATABASE_URL and apply the Prisma schema.</p> :
          products.length === 0 ? <p className="mt-10 text-slate-400">No matching products are currently listed.</p> :
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((item) => {
              const photos = Array.isArray(item.custom_photos)
                ? item.custom_photos.filter((value): value is string => typeof value === "string")
                : [];
              return (
              <article key={item.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
                {photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <Link href={`/shop/${item.id}`} aria-label={`View ${item.title}`}><img src={photos[0]} alt={item.title} loading="lazy" className="h-56 w-full bg-slate-900 object-contain" /></Link>
                ) : (
                  <Link href={`/shop/${item.id}`} aria-label={`View ${item.title}`}><div aria-hidden="true" className="flex h-56 items-center justify-center bg-slate-900 text-4xl text-slate-600">♢</div></Link>
                )}
                <div className="p-5">
                <p className="text-xs uppercase tracking-wider text-violet-300">{item.master_card ? labels[item.master_card.tcg_game] : item.product_type.replaceAll("_", " ")}</p>
                <h2 className="mt-3 font-semibold"><Link href={`/shop/${item.id}`} className="hover:text-violet-300">{item.title}</Link></h2>
                <p className="mt-2 text-sm text-slate-400">{item.condition || "Product"}{item.grading_company ? ` · ${item.grading_company} ${item.grade_score || ""}` : ""}</p>
                <p className="mt-4 text-2xl font-bold">£{(item.buyer_price_pence / 100).toFixed(2)}</p>
                <p className="mt-1 text-xs text-slate-500">Sold by {item.supplier.business_name} · {item.stock_quantity} available</p><AddToCartButton offerId={item.id} title={item.title} pricePence={item.buyer_price_pence} />
                </div>
              </article>
              );
            })}
          </div>
        }
      </div>
    </main>
  );
}
