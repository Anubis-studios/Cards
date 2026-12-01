import { describe, expect, it } from "vitest";
import { getIntegrationReadiness } from "./integration-readiness";

describe("integration readiness", () => {
  it("reports missing external configuration without exposing secret values", () => {
    const readiness = getIntegrationReadiness({});
    expect(readiness).toEqual({
      neonAuth: { configured: false },
      dispatchEmail: { configured: false, provider: null },
      objectStorage: { configured: false },
      stripe: { configured: false, mode: "not-configured" },
      shipping: { configured: false, standard: false, tracked: false, insured: false },
    });
    expect(JSON.stringify(readiness)).not.toMatch(/secret|sk_test|api-key/i);
  });

  it("recognizes configured staging services using presence-only checks", () => {
    const readiness = getIntegrationReadiness({
      NEON_AUTH_BASE_URL: "https://auth.example.test",
      NEON_AUTH_COOKIE_SECRET: "a-secret-that-must-not-be-returned",
      BREVO_API_KEY: "a-brevo-key",
      EMAIL_FROM: "Cards <mail@example.test>",
      S3_ENDPOINT: "https://storage.example.test",
      S3_ACCESS_KEY_ID: "an-access-key",
      S3_SECRET_ACCESS_KEY: "a-storage-secret",
      S3_BUCKET: "cards-staging",
      S3_PUBLIC_BASE_URL: "https://images.example.test",
      STRIPE_SECRET_KEY: "sk_test_example",
      STRIPE_WEBHOOK_SECRET: "whsec_example",
      SHIPPING_STANDARD_PENCE: "495",
      SHIPPING_TRACKED_PENCE: "695",
      SHIPPING_INSURED_PENCE: "995",
    });
    expect(readiness).toEqual({
      neonAuth: { configured: true },
      dispatchEmail: { configured: true, provider: "Brevo" },
      objectStorage: { configured: true },
      stripe: { configured: true, mode: "test" },
      shipping: { configured: true, standard: true, tracked: true, insured: true },
    });
    expect(JSON.stringify(readiness)).not.toContain("a-storage-secret");
    expect(JSON.stringify(readiness)).not.toContain("sk_test_example");
  });

  it("recognizes restricted test keys as test mode", () => {
    const readiness = getIntegrationReadiness({
      STRIPE_SECRET_KEY: "rk_test_example",
      STRIPE_WEBHOOK_SECRET: "whsec_example",
    });
    expect(readiness.stripe).toEqual({ configured: true, mode: "test" });
  });

  it.each(["sk_live_example", "rk_live_example"])("flags live Stripe key %s", (key) => {
    const readiness = getIntegrationReadiness({
      STRIPE_SECRET_KEY: key,
      STRIPE_WEBHOOK_SECRET: "whsec_example",
    });
    expect(readiness.stripe).toEqual({ configured: false, mode: "live" });
  });
});
