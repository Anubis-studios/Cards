import { afterEach, describe, expect, it, vi } from "vitest";
import { getStripe } from "./stripe";

describe("Stripe test-mode safety", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails closed when no Stripe key is configured", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect(() => getStripe()).toThrow("Stripe is not configured");
  });

  it.each(["sk_live_example", "rk_live_example", "invalid_key"])(
    "rejects live or unrecognized credentials (%s)",
    (key) => {
      vi.stubEnv("STRIPE_SECRET_KEY", key);
      expect(() => getStripe()).toThrow("Live or unrecognized Stripe credentials are blocked");
    },
  );

  it("accepts a Stripe test-mode secret key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");
    expect(getStripe()).toBeTruthy();
  });

  it("accepts a Stripe test-mode restricted key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "rk_test_example");
    expect(getStripe()).toBeTruthy();
  });
});
