import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ProductType } from "@/generated/prisma/client";
import { prisma } from "./prisma";

const databaseSuite = process.env.RUN_DB_INTEGRATION_TESTS === "true" ? describe : describe.skip;

databaseSuite("PostgreSQL marketplace stock-race integration", () => {
  const suffix = randomUUID();
  let userId: string;
  let supplierId: string;
  let singleStockOfferId: string;
  let secondOfferId: string;

  beforeAll(async () => {
    const user = await prisma.users.create({
      data: { email: `stock-race-${suffix}@example.test`, role: "SUPPLIER" },
    });
    userId = user.id;
    const supplier = await prisma.suppliers.create({
      data: { user_id: userId, business_name: "CI Stock Race Supplier", slug: `ci-stock-race-${suffix}` },
    });
    supplierId = supplier.id;
    const single = await prisma.supplierOffers.create({
      data: {
        supplier_id: supplierId,
        product_type: ProductType.SINGLE,
        title: "CI stock race card",
        supplier_price_pence: 100,
        buyer_price_pence: 113,
        stock_quantity: 1,
        is_active: true,
      },
    });
    singleStockOfferId = single.id;
    const second = await prisma.supplierOffers.create({
      data: {
        supplier_id: supplierId,
        product_type: ProductType.SINGLE,
        title: "CI zero-stock card",
        supplier_price_pence: 100,
        buyer_price_pence: 113,
        stock_quantity: 0,
        is_active: true,
      },
    });
    secondOfferId = second.id;
  });

  afterAll(async () => {
    if (secondOfferId) await prisma.supplierOffers.delete({ where: { id: secondOfferId } });
    if (singleStockOfferId) await prisma.supplierOffers.delete({ where: { id: singleStockOfferId } });
    if (supplierId) await prisma.suppliers.delete({ where: { id: supplierId } });
    if (userId) await prisma.users.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("allows only one of two concurrent reservations for the final unit", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 2 }, () => prisma.supplierOffers.updateMany({
        where: { id: singleStockOfferId, stock_quantity: { gte: 1 }, is_active: true },
        data: { stock_quantity: { decrement: 1 } },
      })),
    );

    expect(attempts.reduce((sum, result) => sum + result.count, 0)).toBe(1);
    const finalOffer = await prisma.supplierOffers.findUnique({ where: { id: singleStockOfferId } });
    expect(finalOffer?.stock_quantity).toBe(0);
  });

  it("rolls back earlier reservations if any item in a multi-item basket is unavailable", async () => {
    await prisma.supplierOffers.update({ where: { id: singleStockOfferId }, data: { stock_quantity: 1 } });

    await expect(prisma.$transaction(async (tx) => {
      const first = await tx.supplierOffers.updateMany({
        where: { id: singleStockOfferId, stock_quantity: { gte: 1 }, is_active: true },
        data: { stock_quantity: { decrement: 1 } },
      });
      if (first.count !== 1) throw new Error("Stock reservation failed");

      const second = await tx.supplierOffers.updateMany({
        where: { id: secondOfferId, stock_quantity: { gte: 1 }, is_active: true },
        data: { stock_quantity: { decrement: 1 } },
      });
      if (second.count !== 1) throw new Error("Stock reservation failed");
    })).rejects.toThrow("Stock reservation failed");

    const finalOffer = await prisma.supplierOffers.findUnique({ where: { id: singleStockOfferId } });
    expect(finalOffer?.stock_quantity).toBe(1);
  });
});
