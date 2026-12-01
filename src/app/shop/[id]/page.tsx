import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductType, TCGGame } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import AddToCartButton from "@/components/AddToCartButton";

export const dynamic = "force-dynamic";

const gameLabels: Record<TCGGame, string> = {
  POKEMON: "Pokémon TCG",
  MAGIC_THE_GATHERING: "Magic: The Gathering",
  YUGIOH: "Yu-Gi-Oh!",
  DISNEY_LORCANA: "Disney Lorcana",
};

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let offer;
  try {
    offer = await prisma.supplierOffers.findFirst({
      where: {
        id,
        is_active: true,
        stock_quantity: { gt: 0 },
        supplier: { is_active: true, onboarding_status: "ACTIVE" },
      },
      include: {
        master_card: true,
        supplier: { select: { business_name: true, slug: true } },
      },
    });
  } catch {
    return (
      <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
        <Link href="/shop" className="text-sm text-violet-300">← Back to shop</Link>
        <h1 className="mt-8 text-2xl font-semibold">Product details are temporarily unavailable</h1>
        <p className="mt-2 text-sm text-slate-400">Please try again shortly.</p>
      </main>
    );
  }

  if (!offer) notFound();
  const photos = Array.isArray(offer.custom_photos)
    ? offer.custom_photos.filter((value): value is string => typeof value === "string")
    : [];
  const category = offer.master_card
    ? gameLabels[offer.master_card.tcg_game]
    : (Object.values(ProductType).includes(offer.product_type) ? offer.product_type.replaceAll("_", " ") : "Trading card product");

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-8 sm:px-8">
      <header className="flex items-center justify-between border-b border-white/10 pb-5">
        <Link href="/" className="text-xl font-semibold">{process.env.NEXT_PUBLIC_STORE_NAME || "Cards Marketplace"}</Link>
        <Link href="/cart" className="text-sm text-violet-300">Basket</Link>
      </header>
      <p className="mt-7 text-sm"><Link href="/shop" className="text-violet-300">Shop</Link> <span className="text-slate-500">/ Product</span></p>
      <div className="mt-7 grid gap-10 md:grid-cols-2">
        <section aria-label="Product photos" className="space-y-3">
          {photos.length > 0 ? photos.map((photo, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={photo} src={photo} alt={`${offer.title} photo ${index + 1}`} loading="lazy" className="max-h-[560px] w-full rounded-2xl border border-white/10 bg-slate-900 object-contain" />
          )) : (
            <div aria-hidden="true" className="flex min-h-80 items-center justify-center rounded-2xl border border-white/10 bg-slate-900 text-6xl text-slate-600">♢</div>
          )}
        </section>
        <section>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">{category}</p>
          <h1 className="mt-3 text-3xl font-bold">{offer.title}</h1>
          <p className="mt-3 text-sm text-slate-400">
            {offer.condition || "Condition not specified"}
            {offer.grading_company ? ` · ${offer.grading_company} ${offer.grade_score || ""}` : ""}
            {offer.language ? ` · ${offer.language}` : ""}
          </p>
          <p className="mt-7 text-3xl font-bold">£{(offer.buyer_price_pence / 100).toFixed(2)}</p>
          <p className="mt-2 text-sm text-slate-400">Sold by {offer.supplier.business_name}</p>
          <p className="mt-1 text-sm text-slate-400">{offer.stock_quantity} available</p>
          <AddToCartButton offerId={offer.id} title={offer.title} pricePence={offer.buyer_price_pence} />
          <div className="mt-8 border-t border-white/10 pt-6">
            <h2 className="font-semibold">Product information</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-slate-400">Product type</dt><dd className="text-right">{offer.product_type.replaceAll("_", " ")}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-400">Language</dt><dd className="text-right">{offer.language}</dd></div>
              {offer.finish && <div className="flex justify-between gap-4"><dt className="text-slate-400">Finish</dt><dd className="text-right">{offer.finish}</dd></div>}
              {offer.cert_number && <div className="flex justify-between gap-4"><dt className="text-slate-400">Certification number</dt><dd className="text-right">{offer.cert_number}</dd></div>}
            </dl>
          </div>
          <p className="mt-8 text-xs leading-5 text-slate-500">Delivery charges are calculated at checkout using the configured UK shipping band. Product condition and images are supplied by the independent seller.</p>
        </section>
      </div>
    </main>
  );
}
