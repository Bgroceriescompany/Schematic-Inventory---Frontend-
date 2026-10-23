import { stockFlowArea } from './productLocationStock';
const key = value => String(value ?? '').trim().toUpperCase();

export function outletStockProducts(products, stock, locations, outlet, outlets = []) {
  if (!outlet) return [];
  const identities = new Set([outlet.id, outlet.code, outlet.name, outlet.description].map(key).filter(Boolean));
  const locationsById = new Map(locations.map(location => [String(location.id), location]));
  const isWarehouse = item => key(item.area || item.type) === 'WAREHOUSE' || /warehouse/i.test(item.description || item.name || '');
  const warehouseCount = outlets.filter(isWarehouse).length;
  const productIds = new Map(products.map(product => [String(product.id), product]));
  const productSkus = new Map(products.filter(product => product.code || product.sku).map(product => [key(product.code || product.sku), product]));
  return stock.flatMap(row => {
    const location = locationsById.get(String(row.locationId)) || {};
    const owners = [row.outletId, row.outletCode, location.outletId, location.outletCode, location.outlet, location.store, location.storeName].map(key).filter(Boolean);
    const explicitMatch = owners.some(owner => identities.has(owner));
    const area = stockFlowArea({ ...row, area: location.area });
    // Only the two original outlets have a legacy area mapping. Never infer
    // ownership for multiple warehouses, or override an explicit outlet ID.
    const explicitOwner = row.outletId || row.outletCode || location.outletId || location.outletCode || location.outlet;
    const legacyMatch = !explicitOwner && (
      (key(outlet.code) === 'OUT-002' && warehouseCount === 1 && area === 'WAREHOUSE') ||
      (key(outlet.code) === 'OUT-001' && outlets.filter(item => !isWarehouse(item)).length === 1 && ['STORE', 'STOCK_ROOM'].includes(area))
    );
    if ((!explicitMatch && !legacyMatch) || !row.locationId || !Number.isFinite(Number(row.qty)) || Number(row.qty) <= 0) return [];
    const product = productIds.get(String(row.productId)) || productSkus.get(key(row.productSku));
    if (!product) return [];
    return [{ ...product, onHand: Number(row.qty), locationId: row.locationId,
      locationCode: row.locationCode || row.locationFullCode || location.code || '', batchNo: row.batchNo || '',
      stockKey: JSON.stringify([String(product.id), String(row.locationId), row.batchNo || '']) }];
  });
}
