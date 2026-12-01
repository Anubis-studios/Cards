import Stripe from "stripe";

let stripeClient: Stripe | null = null;

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY.");
  if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) {
    throw new Error("Live or unrecognized Stripe credentials are blocked. Configure a Stripe test-mode key.");
  }
  if (!stripeClient) stripeClient = new Stripe(key);
  return stripeClient;
}
