/**
 * Entity Model: LocationCode
 * Matches backend com.bgroceries.mapping.entity.LocationCode
 *
 * Represents an exact planogram shelf slot / physical location code in B'Groceries:
 * e.g. BG01-GRC-A01-L-BE01-S01-P01
 */

export function createLocationCode({
  id = null,
  code = '',
  fullCode = '',
  store = 'BG01',
  storeName = "សាខាទី១ (B' Groceries Hyperstore)",
  zone = 'GRC',
  zoneName = 'Grocery',
  zoneNameKm = 'គ្រឿងទេស និងអាហារស្ងួត',
  aisle = 'A01',
  round = 'A01',
  side = 'L',
  bay = 'B01',
  block = 'B01',
  shelf = 'S01',
  cell = 'S01',
  position = 'P01',
  categoryDesc = '',
  categoryEn = '',
  categoryKm = '',
  barcode = '',
  remark = '',
  area = 'STORE',
  status = 'ACTIVE',
  productId = null,
  blockId = null,
} = {}) {
  const normCode = (code || fullCode || '').trim();
  const normFullCode = (fullCode || code || '').trim();
  const normAisle = (aisle || round || '').trim();
  const normBay = (bay || block || '').trim();
  const normShelf = (shelf || cell || '').trim();

  return {
    id: id || `loc-${normCode.toLowerCase().replace(/[^a-z0-9]/g, '-') || Date.now()}`,
    code: normCode,
    fullCode: normFullCode,
    store: store || 'BG01',
    storeName: storeName || "សាខាទី១ (B' Groceries Hyperstore)",
    zone: zone || 'GRC',
    zoneName: zoneName || zone,
    zoneNameKm: zoneNameKm || zoneName || zone,
    aisle: normAisle,
    round: normAisle,
    side: (side || 'L').trim().toUpperCase(),
    bay: normBay,
    block: normBay,
    shelf: normShelf,
    cell: normShelf,
    position: (position || 'P01').trim().toUpperCase(),
    categoryDesc: (categoryDesc || '').trim(),
    categoryEn: (categoryEn || '').trim(),
    categoryKm: (categoryKm || '').trim(),
    barcode: (barcode || normCode || '').trim(),
    remark: (remark || '').trim(),
    area: area || 'STORE',
    status: status || 'ACTIVE',
    productId: productId || null,
    blockId: blockId || null,
  };
}

/**
 * Validates whether an object complies with the LocationCode entity structure
 */
export function isLocationCode(obj) {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.code === 'string' &&
    obj.code.length > 0 &&
    typeof obj.area === 'string'
  );
}
