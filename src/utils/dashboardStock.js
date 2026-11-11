import { REPORT_AREAS } from './stockReport.js';

export function groupDashboardProducts(rows) {
  const grouped = new Map();
  for (const row of rows) {
    if (!grouped.has(row.productKey)) grouped.set(row.productKey, { ...row, areas: {}, total: 0 });
    const product = grouped.get(row.productKey);
    product.areas[row.area] = (product.areas[row.area] || 0) + (row.qty ?? 0);
    product.total += row.qty ?? 0;
  }
  return [...grouped.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export function buildShelfAlerts(rows, blocks = []) {
  const groups = new Map();
  for (const row of rows) {
    if (row.area !== 'STORE' || row.qty == null) continue;
    const key = `${row.productKey}:${row.locationCode}`;
    if (!groups.has(key)) groups.set(key, { ...row, qty: 0 });
    groups.get(key).qty += row.qty;
  }
  return [...groups.values()].flatMap(row => {
    const block = blocks.find(b => (b.code || b.locationCode) === row.locationCode);
    const rawCapacity = block?.capacity;
    const capacity = rawCapacity != null && Number(rawCapacity) > 0 ? Number(rawCapacity) : null;
    const threshold = row.minStock != null && row.minStock !== '' && Number.isFinite(Number(row.minStock)) ? Number(row.minStock) : 5;
    if (row.qty > threshold) return [];
    return [{ id: `${row.productKey}:${row.locationCode}`, productId: row.productId, sku: row.sku, name: row.name,
      location: row.locationCode, stock: row.qty, capacity, unit: row.unit, img: row.imageUrl,
      urgency: row.qty <= 0 ? 'CRITICAL' : 'LOW', neededQty: Math.max(1, (capacity ?? threshold + 1) - row.qty), threshold }];
  }).sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
}

export function stockAreaTotals(rows) {
  return [...REPORT_AREAS, 'RECEIVING'].map(area => {
    const selected = rows.filter(r => r.area === area);
    return { area, qty: selected.reduce((sum, r) => sum + (r.qty ?? 0), 0), products: new Set(selected.filter(r => r.qty > 0).map(r => r.productKey)).size };
  });
}
