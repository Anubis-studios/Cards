type Environment = Record<string, string | undefined>;

function has(env: Environment, key: string) {
  return Boolean(env[key]?.trim());
}

function validPence(env: Environment, key: string) {
  const raw = env[key];
  if (!raw || !/^\\d+$/.test(raw)) return false;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 0 && value <= 100_000;
}

/** Reports configuration presence only. Never returns credentials, URLs or shipping amounts. */
export function getIntegrationReadiness(env: Environment = process.env) {
  const stripeKey = env.STRIPE_SECRET_KEY?.trim() ?? "";
  const stripeMode = stripeKey.startsWith("sk_test_") || stripeKey.startsWith("rk_test_")
    ? "test"
    : stripeKey.startsWith("sk_live_") || stripeKey.startsWith("rk_live_")
      ? "live"
      : stripeKey ? "unknown" : "not-configured";
  const dispatchProvider = has(env, "BREVO_API_KEY") ? "Brevo" : has(env, "RESEND_API_KEY") ? "Resend" : null;
  const shipping = {
    standard: validPence(env, "SHIPPING_STANDARD_PENCE"),
    tracked: validPence(env, "SHIPPING_TRACKED_PENCE"),
    insured: validPence(env, "SHIPPING_INSURED_PENCE"),
  };

  return {
    neonAuth: {
      configured: has(env, "NEON_AUTH_BASE_URL") && has(env, "NEON_AUTH_COOKIE_SECRET"),
    },
    dispatchEmail: {
      configured: Boolean(dispatchProvider && has(env, "EMAIL_FROM")),
      provider: dispatchProvider,
    },
    objectStorage: {
      configured: ["S3_ENDPOINT", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_BUCKET", "S3_PUBLIC_BASE_URL"].every((key) => has(env, key)),
    },
    stripe: {
      configured: stripeMode === "test" && has(env, "STRIPE_WEBHOOK_SECRET"),
      mode: stripeMode,
    },
    shipping: {
      configured: shipping.standard && shipping.tracked && shipping.insured,
      ...shipping,
    },
  };
}
