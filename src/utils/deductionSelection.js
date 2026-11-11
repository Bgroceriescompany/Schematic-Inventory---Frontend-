const normalized = value => String(value ?? '').trim().toUpperCase();
export function deductionStockAt(rows, location, productId) {
  if (!location || productId == null) return 0;
  const codes = [location.code, location.fullCode].filter(Boolean).map(normalized);
  return rows.filter(row => String(row.productId) === String(productId) &&
    ((location.id != null && row.locationId != null && String(row.locationId) === String(location.id)) ||
      codes.includes(normalized(row.locationCode || row.locationFullCode))))
    .reduce((total, row) => total + (Number.isFinite(Number(row.qty)) ? Number(row.qty) : 0), 0);
}
export function deductionSourceOptions(locations, rows, productId, allowed) {
  if (productId == null) return [];
  return locations.filter(location => allowed(location) && deductionStockAt(rows, location, productId) > 0);
}
export function withDeductionBalance(product, rows, location) {
  if (!product) return null;
  const qty = deductionStockAt(rows, location, product.id);
  return { ...product, onHand: qty, stockQty: qty, stock: qty };
}
