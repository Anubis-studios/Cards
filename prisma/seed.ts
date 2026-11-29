import { PrismaClient, TCGGame, ProductType, CardCondition, GradingCompany, SupplierOnboardingStatus, OrderStatus, FulfilmentStatus } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { calculateBuyerPricePence } from "../src/lib/money";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/cards_marketplace?schema=public" });
const prisma = new PrismaClient({ adapter });

async function main() {
  if (process.env.ALLOW_DEMO_SEED !== "true") throw new Error("Set ALLOW_DEMO_SEED=true to run the non-production demo seed.");
  if (process.env.NODE_ENV === "production") throw new Error("Demo seed is blocked in production.");
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!adminPassword || adminPassword.length < 16 || !demoPassword || demoPassword.length < 16) {
    throw new Error("Set SEED_ADMIN_PASSWORD and SEED_DEMO_PASSWORD to unique passwords of at least 16 characters.");
  }

  const [adminHash, demoHash] = await Promise.all([hash(adminPassword, 12), hash(demoPassword, 12)]);
  const admin = await prisma.users.upsert({
    where: { email: "admin@cards.local" },
    update: { password_hash: adminHash, role: "ADMIN" },
    create: { email: "admin@cards.local", password_hash: adminHash, role: "ADMIN" },
  });
  const buyer = await prisma.users.upsert({
    where: { email: "buyer@cards.local" },
    update: { password_hash: demoHash, role: "BUYER" },
    create: { email: "buyer@cards.local", password_hash: demoHash, role: "BUYER" },
  });
  const sellerAUser = await prisma.users.upsert({
    where: { email: "seller-one@cards.local" },
    update: { password_hash: demoHash, role: "SUPPLIER" },
    create: { email: "seller-one@cards.local", password_hash: demoHash, role: "SUPPLIER" },
  });
  const sellerBUser = await prisma.users.upsert({
    where: { email: "seller-two@cards.local" },
    update: { password_hash: demoHash, role: "SUPPLIER" },
    create: { email: "seller-two@cards.local", password_hash: demoHash, role: "SUPPLIER" },
  });

  const [sellerA, sellerB] = await Promise.all([
    prisma.suppliers.upsert({
      where: { slug: "demo-card-house" },
      update: { business_name: "Demo Card House", user_id: sellerAUser.id, is_active: true, onboarding_status: SupplierOnboardingStatus.ACTIVE },
      create: { user_id: sellerAUser.id, business_name: "Demo Card House", slug: "demo-card-house", is_active: true, onboarding_status: SupplierOnboardingStatus.ACTIVE },
    }),
    prisma.suppliers.upsert({
      where: { slug: "demo-collectibles" },
      update: { business_name: "Demo Collectibles", user_id: sellerBUser.id, is_active: true, onboarding_status: SupplierOnboardingStatus.ACTIVE },
      create: { user_id: sellerBUser.id, business_name: "Demo Collectibles", slug: "demo-collectibles", is_active: true, onboarding_status: SupplierOnboardingStatus.ACTIVE },
    }),
  ]);

  const catalog = [
    { key: "pokemon-001", game: TCGGame.POKEMON, set: "DEMO01", number: "001", title: "Demo Pokémon Single", supplier: sellerA, type: ProductType.SINGLE, condition: CardCondition.NM, price: 850, stock: 5 },
    { key: "magic-001", game: TCGGame.MAGIC_THE_GATHERING, set: "DEMO01", number: "001", title: "Demo Magic Single", supplier: sellerB, type: ProductType.SINGLE, condition: CardCondition.LP, price: 3200, stock: 3 },
    { key: "yugioh-graded", game: TCGGame.YUGIOH, set: "DEMO02", number: "PSA10", title: "Demo Yu-Gi-Oh! Graded Slab", supplier: sellerA, type: ProductType.GRADED_SLAB, condition: CardCondition.NM, grading: GradingCompany.PSA, grade: "10", price: 24000, stock: 1 },
    { key: "lorcana-sealed", game: TCGGame.DISNEY_LORCANA, set: "DEMO03", number: "BOX", title: "Demo Lorcana Sealed Booster Box", supplier: sellerB, type: ProductType.SEALED, price: 11000, stock: 2 },
    { key: "accessory-sleeves", game: TCGGame.POKEMON, set: "ACCESSORY", number: "SLEEVES", title: "Clear Card Sleeves 100 Pack", supplier: sellerA, type: ProductType.ACCESSORY, price: 650, stock: 20 },
  ];

  const offers = [];
  for (const item of catalog) {
    const master = await prisma.masterCards.upsert({
      where: { tcg_game_set_code_card_number: { tcg_game: item.game, set_code: item.set, card_number: item.number } },
      update: { title: item.title },
      create: { tcg_game: item.game, set_code: item.set, card_number: item.number, title: item.title },
    });
    const offer = await prisma.supplierOffers.upsert({
      where: { id: item.key },
      update: {
        supplier_id: item.supplier.id, master_card_id: master.id, product_type: item.type, title: item.title,
        supplier_price_pence: item.price, buyer_price_pence: calculateBuyerPricePence(item.price), stock_quantity: item.stock,
        is_active: true, condition: item.condition, grading_company: item.grading, grade_score: item.grade,
      },
      create: {
        id: item.key, supplier_id: item.supplier.id, master_card_id: master.id, product_type: item.type, title: item.title,
        supplier_price_pence: item.price, buyer_price_pence: calculateBuyerPricePence(item.price), stock_quantity: item.stock,
        is_active: true, condition: item.condition, grading_company: item.grading, grade_score: item.grade,
      },
    });
    offers.push(offer);
  }

  const seedOrder = await prisma.orders.upsert({
    where: { checkout_key: "demo-seed-order-v1" },
    update: {},
    create: {
      buyer_id: buyer.id,
      status: OrderStatus.PENDING,
      total_buyer_pence: offers[0].buyer_price_pence + 495,
      platform_markup_pence: offers[0].buyer_price_pence - offers[0].supplier_price_pence,
      shipping_pence: 495,
      shipping_address: { name: "Demo Buyer", line1: "1 Example Street", city: "Leicester", postcode: "LE1 1AA", country: "GB" },
      checkout_key: "demo-seed-order-v1",
      order_items: { create: [{
        offer_id: offers[0].id, quantity: 1, unit_price_pence: offers[0].buyer_price_pence,
        supplier_unit_price_pence: offers[0].supplier_price_pence,
        platform_markup_pence: offers[0].buyer_price_pence - offers[0].supplier_price_pence,
        product_title_snapshot: offers[0].title, condition_snapshot: offers[0].condition,
      }] },
      fulfilment_orders: { create: [{ supplier_id: sellerA.id, status: FulfilmentStatus.PENDING }] },
    },
  });

  console.log({ admin: admin.email, buyer: buyer.email, suppliers: [sellerA.slug, sellerB.slug], offers: offers.length, seedOrder: seedOrder.id });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
