import { stockFlowArea } from './productLocationStock.js';

export const REPORT_AREAS = ['STORE', 'STOCK_ROOM', 'WAREHOUSE'];
export const AREA_LABELS = { STORE: 'Main Store', STOCK_ROOM: 'Stock Room', WAREHOUSE: 'Warehouse', RECEIVING: 'Receiving Stage', UNKNOWN: 'Unclassified' };
const key = value => String(value ?? '').trim().toUpperCase();

export function buildStockReport(stock, products, locations) {
  const byId = new Map(products.map(p => [String(p.id), p]));
  const bySku = new Map(products.filter(p => key(p.code || p.sku)).map(p => [key(p.code || p.sku), p]));
  const locIds = new Map(locations.map(l => [String(l.id), l]));
  const locCodes = new Map(locations.map(l => [key(l.code || l.fullCode), l]));
  return stock.map(row => {
    const product = byId.get(String(row.productId)) || bySku.get(key(row.productSku)) || {};
    const location = locIds.get(String(row.locationId)) || locCodes.get(key(row.locationCode || row.locationFullCode));
    const code = row.locationCode || row.locationFullCode || location?.code || location?.fullCode || '';
    const area = code || row.locationArea || location?.area ? stockFlowArea({ ...row, locationCode: code, area: location?.area }) : 'UNKNOWN';
    const qty = row.qty == null || row.qty === '' || !Number.isFinite(Number(row.qty)) ? null : Number(row.qty);
    const rawCost = product.averageCost ?? product.cost ?? product.standardCost;
    const cost = rawCost == null || rawCost === '' || !Number.isFinite(Number(rawCost)) ? null : Number(rawCost);
    const name = product.nameEn || product.name || row.productNameEn || row.productSku || 'Unknown product';
    return { ...row, area, locationCode: code || 'Unassigned', sku: product.code || product.sku || row.productSku || '',
      name: typeof name === 'object' ? name.en || name.kh || '' : name,
      barcode: product.barcode || product.barCode || row.productBarcode || '',
      imageUrl: product.imageUrl || product.image || product.images?.[0] || row.productImageUrl || null,
      minStock: product.minStockThreshold ?? product.reorderPoint ?? null,
      qty, cost, value: qty == null || cost == null ? null : qty * cost,
      unit: product.unit || product.uom || row.productUnit || 'UNIT',
      productKey: String(row.productId ?? row.productSku),
    };
  });
}

export function summarizeStock(rows) {
  return { products: new Set(rows.map(r => r.productKey)).size,
    locations: new Set(rows.map(r => r.locationCode)).size,
    qty: rows.reduce((sum, r) => sum + (r.qty ?? 0), 0),
    value: rows.reduce((sum, r) => sum + (r.value ?? 0), 0),
    missing: rows.filter(r => r.value == null).length };
}
