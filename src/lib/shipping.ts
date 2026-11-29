export type ShippingBand = "STANDARD" | "TRACKED" | "INSURED";

export function calculateShippingPence(goodsSubtotalPence: number): { amountPence: number; band: ShippingBand } {
  const thresholdTracked = 2000;
  const thresholdInsured = 15000;
  const band: ShippingBand = goodsSubtotalPence >= thresholdInsured ? "INSURED" : goodsSubtotalPence >= thresholdTracked ? "TRACKED" : "STANDARD";
  const key = band === "INSURED" ? "SHIPPING_INSURED_PENCE" : band === "TRACKED" ? "SHIPPING_TRACKED_PENCE" : "SHIPPING_STANDARD_PENCE";
  const raw = process.env[key];
  if (!raw || !/^\d+$/.test(raw)) throw new Error(`${key} must be configured as an integer amount in pence.`);
  const amountPence = Number(raw);
  if (!Number.isSafeInteger(amountPence) || amountPence < 0 || amountPence > 100_000) throw new Error(`${key} is outside the supported range.`);
  return { amountPence, band };
}
