import { describe, expect, it } from "vitest";
import { allocateShippingPence, calculateBuyerPricePence } from "./money";

describe("buyer markup", () => {
  it("applies the 13 percent markup and rounds to the nearest penny", () => {
    expect(calculateBuyerPricePence(850)).toBe(961);
    expect(calculateBuyerPricePence(3200)).toBe(3616);
    expect(calculateBuyerPricePence(1)).toBe(1);
  });

  it("rejects floating point and non-positive supplier amounts", () => {
    expect(() => calculateBuyerPricePence(10.5)).toThrow();
    expect(() => calculateBuyerPricePence(0)).toThrow();
  });
});

describe("shipping allocation", () => {
  it("allocates every penny across multiple suppliers", () => {
    const allocation = allocateShippingPence(495, [
      { supplierId: "a", buyerGoodsPence: 1000 },
      { supplierId: "b", buyerGoodsPence: 2000 },
      { supplierId: "c", buyerGoodsPence: 3000 },
    ]);
    expect(allocation.reduce((sum, item) => sum + item.amountPence, 0)).toBe(495);
  });

  it("assigns all shipping to the only supplier", () => {
    expect(allocateShippingPence(350, [{ supplierId: "a", buyerGoodsPence: 1000 }])).toEqual([
      { supplierId: "a", amountPence: 350 },
    ]);
  });

  it("returns no allocations when there are no suppliers", () => {
    expect(allocateShippingPence(350, [])).toEqual([]);
  });
});
