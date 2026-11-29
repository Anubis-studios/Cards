import { afterEach, describe, expect, it, vi } from "vitest";
import { calculateShippingPence } from "./shipping";

afterEach(() => vi.unstubAllEnvs());

describe("shipping bands", () => {
  it("uses the standard rate below £20", () => {
    vi.stubEnv("SHIPPING_STANDARD_PENCE", "299");
    expect(calculateShippingPence(1999)).toEqual({ amountPence: 299, band: "STANDARD" });
  });

  it("uses the tracked rate from £20", () => {
    vi.stubEnv("SHIPPING_TRACKED_PENCE", "399");
    expect(calculateShippingPence(2000)).toEqual({ amountPence: 399, band: "TRACKED" });
  });

  it("uses the insured rate from £150", () => {
    vi.stubEnv("SHIPPING_INSURED_PENCE", "599");
    expect(calculateShippingPence(15000)).toEqual({ amountPence: 599, band: "INSURED" });
  });

  it("rejects missing or non-integer configured rates", () => {
    vi.stubEnv("SHIPPING_STANDARD_PENCE", "4.95");
    expect(() => calculateShippingPence(500)).toThrow();
  });
});
