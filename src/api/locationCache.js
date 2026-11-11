import { locationArea } from '../utils/locationArea';
import { mainStoreCode } from '../utils/mainStoreCode';
import { toLocationArray } from '../utils/planogramData';
import { saveMappingCache } from '../utils/mappingCache';
import { loadStockCollection, saveStockCollection } from './cache.js';

// ===== ADMIN LOCATION CODES (Stocks → Location Codes) =====
export function syncLocationCodeToPlanogramDb(loc) {
  try {
    const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db');
    if (!raw) return;
    const db = JSON.parse(raw);
    if (!Array.isArray(db.zones)) return;

    // Check or add Zone
    const targetArea = locationArea(loc);
    const rawZone = (loc.zone || (targetArea === 'STOCK_ROOM' ? 'SR-GRC' : 'GRC')).trim().toUpperCase();
    const zoneCode = targetArea === 'STOCK_ROOM' && !rawZone.startsWith('SR-') ? `SR-${rawZone}` : rawZone;

    let zone = db.zones.find(
      (z) => z.area === targetArea && (
        (z.code || '').toUpperCase() === zoneCode ||
        (z.code || '').toUpperCase() === rawZone ||
        (z.code || '').toUpperCase().replace(/^SR-/, '') === rawZone.replace(/^SR-/, '')
      )
    );
    if (!zone) {
      const zNum = db.zones.length + 1;
      zone = {
        id: `zone-${zoneCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${zNum}`,
        code: zoneCode,
        number: zNum,
        nameEn: loc.zoneName || (targetArea === 'STOCK_ROOM' ? 'Stock Room Reserve' : 'Custom Zone'),
        nameKm: loc.zoneNameKm || loc.zoneName || (targetArea === 'STOCK_ROOM' ? 'ឃ្លាំងស្តុកបម្រុង' : 'តំបន់ថ្មី'),
        area: targetArea,
        icon: targetArea === 'STOCK_ROOM' ? '📦' : '📍',
        color: targetArea === 'STOCK_ROOM' ? '#a855f7' : '#77BC1F',
        bg: targetArea === 'STOCK_ROOM' ? 'rgba(168, 85, 247, 0.12)' : 'rgba(119, 188, 31, 0.12)',
      };
      db.zones.push(zone);
    }

    const cleanCode = (loc.code || loc.fullCode || '').trim();

    // Check or add Table (Aisle / Rack)
    let aisleCode = (loc.aisle || loc.round || '').trim().toUpperCase();
    if (!aisleCode || aisleCode === 'A01') {
      const rMatch = cleanCode.match(/^(R\d+)/i);
      if (rMatch) aisleCode = rMatch[1].toUpperCase();
      else if (targetArea === 'STOCK_ROOM') aisleCode = 'RACK-01';
      else aisleCode = 'A01';
    }
    let table = db.tables.find(
      (t) => t.zoneId === zone.id && (
        (t.code || '').toUpperCase() === aisleCode ||
        (t.round || '').toUpperCase() === aisleCode ||
        (t.nameEn || '').toUpperCase() === `RACK ${aisleCode}` ||
        (t.nameEn || '').toUpperCase() === `AISLE ${aisleCode}`
      )
    );
    if (!table) {
      const tNum = db.tables.filter((t) => t.zoneId === zone.id).length + 1;
      table = {
        id: `tbl-${zone.id}-${aisleCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        zoneId: zone.id,
        number: tNum,
        code: aisleCode,
        round: aisleCode,
        side: loc.side || (targetArea === 'STOCK_ROOM' ? 'BOTH' : 'L'),
        nameEn: targetArea === 'STOCK_ROOM' ? `Rack ${aisleCode}` : `Aisle ${aisleCode}`,
        nameKm: targetArea === 'STOCK_ROOM' ? `ធ្នើរ ${aisleCode}` : `ជួរ ${aisleCode}`,
      };
      db.tables.push(table);
    }

    // Check or add Floor (Bay / Level)
    const workbookCode = targetArea === 'STORE' ? mainStoreCode(cleanCode, loc) : null;
    let bayCode = workbookCode?.bayCode || (targetArea === 'STOCK_ROOM'
      ? (loc.bay || loc.block || loc.shelf || '')
      : (loc.shelf || loc.bay || loc.block || '')
    ).trim().toUpperCase();
    if (!bayCode || bayCode === 'S01' || bayCode === 'B01') {
      const gMatch = cleanCode.match(/-(G\d+|B\d+)/i);
      const rMatch = cleanCode.match(/-(R\d+)/i);
      const sMatch = cleanCode.match(/-(S\d+|L\d+)/i);
      if (gMatch) bayCode = gMatch[1].toUpperCase();
      else if (rMatch && targetArea === 'STOCK_ROOM') bayCode = rMatch[1].toUpperCase();
      else if (sMatch) bayCode = sMatch[1].toUpperCase();
      else if (targetArea === 'STOCK_ROOM') bayCode = 'R1';
      else bayCode = 'B01';
    }

    if (targetArea === 'STOCK_ROOM') {
      if (/^G(\d+)$/i.test(bayCode)) bayCode = 'R' + RegExp.$1;
      else if (/^LVL-?(\d+)$/i.test(bayCode)) bayCode = 'R' + RegExp.$1;
      else if (!bayCode.startsWith('R') && /^\d+$/.test(bayCode)) bayCode = 'R' + bayCode;
    }

    let floor = db.floors.find(
      (f) => f.tableId === table.id && (
        (f.code || '').toUpperCase() === bayCode ||
        (f.blockName || '').toUpperCase() === bayCode ||
        (f.nameEn || '').toUpperCase() === `LEVEL ${bayCode}` ||
        (f.nameEn || '').toUpperCase() === `BAY ${bayCode}`
      )
    );
    if (!floor) {
      const fNum = db.floors.filter((f) => f.tableId === table.id).length + 1;
      floor = {
        id: `flr-${table.id}-${bayCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        tableId: table.id,
        number: fNum,
        code: bayCode,
        blockName: bayCode,
        nameEn: targetArea === 'STOCK_ROOM' ? `Level ${bayCode}` : `Bay ${bayCode}`,
        nameKm: targetArea === 'STOCK_ROOM' ? `ជាន់ ${bayCode}` : `ប្លុក ${bayCode}`,
      };
      db.floors.push(floor);
    }

    // Check or add Block (Slot)
    const blockCode = cleanCode;
    let block = db.blocks.find(
      (b) => (b.code || '').toUpperCase() === blockCode.toUpperCase() ||
             (b.locationCode || '').toUpperCase() === blockCode.toUpperCase()
    );
    const resolvedLinkedStoreList = toLocationArray(
      loc.linkedStoreLocations || loc.linkedStoreLocation || loc.mainStoreLocationCode || loc.mainStoreLocation
    );
    const resolvedLinkedStoreStr = resolvedLinkedStoreList.join(', ');
    const resolvedStockRoomList = toLocationArray(
      loc.linkedStockRoom || loc.stockRoomLocation || loc.stockRoomLocationCode
    );
    const resolvedStockRoomStr = resolvedStockRoomList.join(', ');

    if (!block) {
      const bNum = db.blocks.filter((b) => b.floorId === floor.id).length + 1;
      block = {
        area: targetArea,
        id: loc.blockId || `blk-${blockCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        floorId: floor.id,
        number: bNum,
        code: blockCode,
        locationCode: blockCode,
        barcode: loc.barcode || blockCode,
        cell: loc.shelf || loc.cell || 'S01',
        position: workbookCode ? '' : loc.position || 'P01',
        categoryDesc: loc.categoryDesc || '',
        categoryEn: loc.categoryEn || loc.categoryDesc || '',
        categoryKm: loc.categoryKm || '',
        linkedStoreLocation: resolvedLinkedStoreStr,
        linkedStoreLocations: resolvedLinkedStoreList,
        mainStoreLocationCode: resolvedLinkedStoreStr,
        linkedStockRoom: resolvedStockRoomStr,
        stockRoomLocation: resolvedStockRoomStr,
        stockRoomLocationCode: resolvedStockRoomStr,
        productId: loc.productId || null,
        productIds: Array.isArray(loc.productIds) ? loc.productIds : (loc.productId ? [loc.productId] : []),
        assignedProductSku: loc.assignedProductSku || (Array.isArray(loc.assignedProducts) ? loc.assignedProducts[0] : null) || null,
        assignedProductSkus: Array.isArray(loc.assignedProductSkus) ? loc.assignedProductSkus : (Array.isArray(loc.assignedProducts) ? loc.assignedProducts : (loc.assignedProductSku ? [loc.assignedProductSku] : [])),
        assignedProducts: Array.isArray(loc.assignedProducts) ? loc.assignedProducts : (Array.isArray(loc.assignedProductSkus) ? loc.assignedProductSkus : (loc.assignedProductSku ? [loc.assignedProductSku] : [])),
      };
      db.blocks.push(block);
    } else {
      block.floorId = floor.id;
      block.area = targetArea;
      block.cell = loc.shelf || loc.cell || block.cell;
      block.position = workbookCode ? '' : loc.position || block.position;
      block.categoryDesc = loc.categoryDesc || block.categoryDesc;
      block.categoryEn = loc.categoryEn || block.categoryEn;
      block.categoryKm = loc.categoryKm || block.categoryKm;
      block.barcode = loc.barcode || block.barcode || blockCode;
      if (loc.linkedStoreLocation !== undefined || loc.linkedStoreLocations !== undefined || loc.mainStoreLocationCode !== undefined) {
        block.linkedStoreLocation = resolvedLinkedStoreStr;
        block.linkedStoreLocations = resolvedLinkedStoreList;
        block.mainStoreLocationCode = resolvedLinkedStoreStr;
      }
      if (loc.linkedStockRoom !== undefined || loc.stockRoomLocation !== undefined || loc.stockRoomLocationCode !== undefined) {
        block.linkedStockRoom = resolvedStockRoomStr;
        block.stockRoomLocation = resolvedStockRoomStr;
        block.stockRoomLocationCode = resolvedStockRoomStr;
      }
      if (loc.productId !== undefined) block.productId = loc.productId;
      if (loc.productIds !== undefined) block.productIds = loc.productIds;
      if (loc.assignedProductSku !== undefined) block.assignedProductSku = loc.assignedProductSku;
      if (loc.assignedProductSkus !== undefined) block.assignedProductSkus = loc.assignedProductSkus;
      if (loc.assignedProducts !== undefined) block.assignedProducts = loc.assignedProducts;
    }

    // Connect refill mappings
    if (!Array.isArray(db.mappings)) db.mappings = [];
    if (targetArea === 'STOCK_ROOM' && resolvedLinkedStoreList.length > 0) {
      for (const storeCode of resolvedLinkedStoreList) {
        const storeBlock = db.blocks.find(
          (sb) => (sb.code || '').toUpperCase() === storeCode.toUpperCase() ||
                  (sb.locationCode || '').toUpperCase() === storeCode.toUpperCase()
        );
        if (storeBlock) {
          const mapExists = db.mappings.some(
            (m) => m.stockBlockId === block.id && m.storeBlockId === storeBlock.id
          );
          if (!mapExists) {
            db.mappings.push({
              id: `map-${storeBlock.id}-${block.id}`,
              code: `MS-${db.mappings.length + 1}`,
              storeBlockId: storeBlock.id,
              stockBlockId: block.id,
              productId: storeBlock.productId || block.productId || null,
            });
          }
          if (storeBlock.productId && !block.productId) {
            block.productId = storeBlock.productId;
          }
        }
      }
    }

    // Also update db.locationCodes array if present
    if (!Array.isArray(db.locationCodes)) {
      db.locationCodes = [];
    }
    const idx = db.locationCodes.findIndex((l) => l.id === loc.id || l.code === loc.code);
    if (idx >= 0) {
      db.locationCodes[idx] = { ...db.locationCodes[idx], ...loc };
    } else {
      db.locationCodes.unshift(loc);
    }

    saveMappingCache(db);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: db }));
      window.dispatchEvent(new Event('storage'));
    }
  } catch (err) {
    console.error('Failed to sync LocationCode to planogram db:', err);
  }
}

export const loadStockLocationCodes = () => {
  const existing = loadStockCollection('location-codes');
  if (existing.length > 0) return existing;

  try {
    const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.locationCodes) && parsed.locationCodes.length > 0) {
        saveStockCollection('location-codes', parsed.locationCodes);
        return parsed.locationCodes;
      }
    }
  } catch {}

  return [];
};

function removeLocationsFromPlanogram(locationIds) {
  const targets = new Set(locationIds.map(String));
  const items = loadStockLocationCodes().filter(loc => targets.has(String(loc.id)) || targets.has(String(loc.code)));
  if (!items.length) return;
  const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db');
  if (!raw) return;
  const db = JSON.parse(raw);
  const codes = new Set(items.map(item => item.code).filter(Boolean));
  const blockIds = new Set(items.map(item => item.blockId).filter(Boolean));
  const itemIds = new Set(items.map(item => item.id).filter(id => id != null));
  const ids = new Set((db.blocks || []).filter(block => blockIds.has(block.id) || codes.has(block.code) || codes.has(block.locationCode)).map(block => block.id));
  db.blocks = (db.blocks || []).filter(block => !ids.has(block.id));
  db.locationCodes = (db.locationCodes || []).filter(loc => !itemIds.has(loc.id) && !codes.has(loc.code));
  db.mappings = (db.mappings || []).filter(mapping => !ids.has(mapping.blockId) && !ids.has(mapping.stockBlockId) && !ids.has(mapping.storeBlockId));
  saveMappingCache(db);
  window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: db }));
}

export const removeLocationFromPlanogram = id => removeLocationsFromPlanogram([id]);

export function commitDeletedLocations(ids) {
  removeLocationsFromPlanogram(ids);
  const targets = new Set(ids.map(String));
  const updated = loadStockLocationCodes().filter(item => !targets.has(String(item.id)) && !targets.has(String(item.code)));
  saveStockCollection('location-codes', updated);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updated }));
}
