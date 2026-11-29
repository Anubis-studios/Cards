import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/generated/prisma/client", () => ({
  ProductType: { SINGLE: "SINGLE" },
  TCGGame: { POKEMON: "POKEMON" },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    supplierOffers: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

import { GET } from "./route";
import { prisma } from "@/lib/prisma";

const offers = prisma.supplierOffers as unknown as {
  findMany: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
};

function search(params = "") {
  return GET(new Request(`http://localhost/api/products${params}`));
}

describe("product search query validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    offers.findMany.mockResolvedValue([]);
    offers.count.mockResolvedValue(0);
  });

  it.each(["?page=abc", "?page=1.5", "?page=0", "?page=1001"])(
    "rejects invalid page parameter %s",
    async (params) => {
      const response = await search(params);
      expect(response.status).toBe(400);
      expect(offers.findMany).not.toHaveBeenCalled();
    },
  );

  it.each(["?limit=abc", "?limit=1.5", "?limit=0", "?limit=49"])(
    "rejects invalid limit parameter %s",
    async (params) => {
      const response = await search(params);
      expect(response.status).toBe(400);
      expect(offers.findMany).not.toHaveBeenCalled();
    },
  );

  it.each(["?minPrice=-1", "?minPrice=1.5", "?minPrice=abc", "?maxPrice=-1", "?maxPrice=1.5", "?maxPrice=abc"])(
    "rejects invalid price filter %s",
    async (params) => {
      const response = await search(params);
      expect(response.status).toBe(400);
      expect(offers.findMany).not.toHaveBeenCalled();
    },
  );

  it("rejects a minimum price greater than the maximum", async () => {
    const response = await search("?minPrice=500&maxPrice=499");
    expect(response.status).toBe(400);
    expect(offers.findMany).not.toHaveBeenCalled();
  });

  it("applies valid pence filters and bounded pagination", async () => {
    const response = await search("?page=2&limit=12&minPrice=100&maxPrice=900");
    expect(response.status).toBe(200);
    expect(offers.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        buyer_price_pence: { gte: 100, lte: 900 },
      }),
      skip: 12,
      take: 12,
    }));
  });

  it("uses safe defaults when filters are omitted", async () => {
    const response = await search();
    expect(response.status).toBe(200);
    expect(offers.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 0,
      take: 24,
    }));
  });
});
