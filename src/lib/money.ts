export function calculateBuyerPricePence(supplierPricePence: number) {
  if (!Number.isSafeInteger(supplierPricePence) || supplierPricePence <= 0) {
    throw new Error("Supplier price must be a positive integer amount in pence.");
  }
  return Math.floor((supplierPricePence * 113 + 50) / 100);
}

export function allocateShippingPence(
  shippingPence: number,
  suppliers: { supplierId: string; buyerGoodsPence: number }[],
) {
  if (!Number.isSafeInteger(shippingPence) || shippingPence < 0) throw new Error("Shipping must be a non-negative integer amount in pence.");
  if (suppliers.some((supplier) => !Number.isSafeInteger(supplier.buyerGoodsPence) || supplier.buyerGoodsPence < 0)) {
    throw new Error("Supplier goods subtotals must be non-negative integer pence.");
  }
  const total = suppliers.reduce((sum, supplier) => sum + supplier.buyerGoodsPence, 0);
  let remaining = shippingPence;
  return suppliers.map((supplier, index) => {
    const amount = index === suppliers.length - 1
      ? remaining
      : total > 0 ? Math.floor(shippingPence * supplier.buyerGoodsPence / total) : 0;
    remaining -= amount;
    return { supplierId: supplier.supplierId, amountPence: amount };
  });
}
