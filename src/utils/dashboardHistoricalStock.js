import { dashboardDateKey } from './dashboardDateRange.js';

// Restore balances at the exclusive end of the chosen calendar range by
// undoing subsequent ledger movements. Never sum receipts as if they were stock.
export function dashboardHistoricalStock(current, movements, range, now = new Date()) {
  if (range.end > dashboardDateKey(now)) return { rows: current, error: '' };
  const result = new Map();
  const key = row => `${row.productId}|${row.locationId || row.locationCode}`;
  for (const row of current) {
    const id = key(row);
    const previous = result.get(id);
    result.set(id, { ...row, qty: (previous?.qty || 0) + Number(row.qty || 0) });
  }
  const apply = (movement, side, delta) => {
    const locationId = movement[`${side}LocationId`];
    const locationCode = movement[`${side}LocationCode`];
    if (!locationId && !locationCode) return;
    const row = { productId: movement.productId, productSku: movement.productSku,
      productNameEn: movement.productName || movement.productNameEn, locationId, locationCode,
      locationArea: movement[`${side}LocationArea`], qty: 0 };
    const id = key(row);
    const previous = result.get(id) || row;
    result.set(id, { ...previous, qty: previous.qty + delta });
  };
  for (const movement of movements) {
    const day = dashboardDateKey(movement.createdAt);
    if (!day) return { rows: [], error: 'Historical stock is unavailable because a movement has no valid date.' };
    if (day < range.end) continue;
    const qty = Number(movement.qty);
    if (!Number.isFinite(qty) || qty < 0 || !movement.productId ||
        !(movement.fromLocationId || movement.fromLocationCode || movement.toLocationId || movement.toLocationCode)) {
      return { rows: [], error: 'Historical stock cannot be reconstructed from incomplete movement records.' };
    }
    apply(movement, 'from', qty);
    apply(movement, 'to', -qty);
  }
  if ([...result.values()].some(row => row.qty < 0)) return { rows: [], error: 'Historical stock is unavailable: the saved ledger and current balances do not reconcile.' };
  return { rows: [...result.values()].filter(row => row.qty > 0), error: '' };
}
