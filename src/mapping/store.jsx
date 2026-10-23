import { locationArea } from '../utils/locationArea';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { emptyDB, seedDB } from './db';
import { toLocationArray } from '../utils/planogramData';

const KEY = 'store-mapping-db-v2';

const isDB = (x) => {
  if (!x || typeof x !== 'object') return false;
  return ['zones', 'tables', 'floors', 'blocks', 'products', 'mappings'].every((k) => Array.isArray(x[k]));
};

export const purgeAllOperationalData = () => {
  try {
    if (typeof localStorage === 'undefined') return;
    const preservedExactKeys = new Set([
      'store_mapping_token',
      'store_mapping_user',
<<<<<<< HEAD
      'store_mapping_session_activity',
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      'store_mapping_local_users',
      'token',
      'user',
      'isLoggedIn',
      'sessionTimeout',
      'sessionExpired',
      'selectedOutlet',
      'app-theme',
      'store-mapping-theme',
      'app-header-position',
      'app-nav-position',
      'app-rtl',
      'app-lang',
      'store-mapping-lang',
      'store_mapping_nav_layout',
      'sidebar_collapsed_desktop',
      'sidebar_collapsed_laptop',
      'sidebar_tablet_expanded',
      'rolesList',
      'store_mapping_roles',
      'bg_outlets_cache',
      'bg_all_data_purged_flag_v3',
    ]);

    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (preservedExactKeys.has(k)) continue;
      if (
        k.startsWith('bgs-stock-') ||
        k.startsWith('store-mapping-db') ||
        k === 'store_mapping_db' ||
        k.startsWith('bg_products_') ||
        k === 'audit_logs' ||
        k === 'refill_history' ||
        k === 'bg_add_product_draft' ||
        k === 'store_mapping_scopes_fallback' ||
        k === 'cart' ||
        k === 'bgs_serial_records'
      ) {
        keysToRemove.push(k);
      }
    }

    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(KEY, JSON.stringify(emptyDB()));
    localStorage.setItem('store_mapping_db', JSON.stringify(emptyDB()));
    localStorage.setItem('refill_history', JSON.stringify([]));
    localStorage.setItem('bg_all_data_purged_flag_v3', 'true');
  } catch (e) {
    console.error('Error purging operational data:', e);
  }
};

// Automatically purge demo/live operational data on initial run if not yet cleared
if (typeof localStorage !== 'undefined' && localStorage.getItem('bg_all_data_purged_flag_v3') !== 'true') {
  purgeAllOperationalData();
}

export const isDummyProduct = (p) => {
  if (!p) return false;
  const pId = String(p.id || '');
  const pSku = String(p.sku || '').trim().toUpperCase();
  const pName = String(p.nameEn || p.name || '').trim();

  // 1. Synthetic or demo ID prefixes
  if (pId.startsWith('p-') || pId.startsWith('demo-') || pId.startsWith('fake-') || pId.startsWith('dummy-')) return true;

  // 2. Legacy demo SKUs
  if (pSku === 'COKE-330' || pSku === 'WATER-500' || pSku === 'SHELF-PROD' || pSku === 'DEMO-001') return true;

  // 3. Category-derived synthetic SKUs: PRO-001, SSI-002, GRC-003, HBC-004, D&D-006, etc.
  if (/^[A-Z&]+-\d{3}$/.test(pSku)) return true;

  // 4. Exact Planogram category names masquerading as product names
  const categoryNames = [
    'Special Promotion', 'Specail Promotion', 'Seasonal Items', 'Seasionale item',
    'Confectionary', "Lady's Care", "Men's Care", 'MILK', 'DRINKING YOGURT', 'YOGURT',
    'EXOTIC BERRY', 'GRAPES', 'APPLE', 'PEAR', 'CITRUS', 'STONEFRUIT', 'TROPICAL FRUITS',
    'Processed Food - VEGETABLE', 'Processed Food - FUITS', 'Processed Food - PROCESS MEAT',
    'Processed Food - SEAFOOD', 'Processed Food - INSTANT FOOD', 'Processed Food - OTHERS',
    'MELON', 'BANANA', 'DRIED', 'ROOT', 'FRUIT VEGE', 'SALAD', 'MUSHROOM', 'BEAN', 'ORGANIC',
    'Safety Vegetables', 'Sefty Vegetable', 'READY TO COOK', 'Grilled Potato', 'Grill potato',
    'FRESH SEAFOOD', 'PORK', 'BEEF', 'CHICKEN', 'HAM', 'FISHBALL', 'SAUSAGE', 'PICKLES',
    'VEGETARIAN', 'TOFU', 'NOODLES', 'WINE/', 'WINECHILE', 'WINECHAMPAGNE', 'WINEITALY',
    'WINEFRANCE', 'WINEAUSTRALIA', 'WINEAMENRICA', 'LOCAL LIQOUR', 'BRANDY', 'WHISKY',
    'ICE-CREAM CUBE', 'ICE-CREAM STICK', 'ICE-CREAM CORN'
  ];
  if (categoryNames.some((c) => c.toLowerCase() === pName.toLowerCase())) return true;

  return false;
};

export const sanitizeDbState = (state) => {
  if (!state || typeof state !== 'object') return emptyDB();
  const rawProducts = Array.isArray(state.products) ? state.products : [];
  const realProducts = rawProducts.filter((p) => !isDummyProduct(p));

  const realIds = new Set(realProducts.map((p) => String(p.id)));
  const realSkus = new Set(realProducts.map((p) => String(p.sku).trim().toUpperCase()));

  const cleanBlocks = (Array.isArray(state.blocks) ? state.blocks : []).map((b) => {
    if (!b) return null;
    const rawIds = Array.isArray(b.productIds) ? b.productIds : (b.productId ? [b.productId] : []);
    const validProductIds = rawIds.filter((pid) => realIds.has(String(pid)));
    const rawSkus = Array.isArray(b.assignedProductSkus)
      ? b.assignedProductSkus
      : (Array.isArray(b.assignedProducts) ? b.assignedProducts : (b.assignedProductSku ? [b.assignedProductSku] : []));
    const validProductSkus = rawSkus.filter((sku) => realSkus.has(String(sku).trim().toUpperCase()));

    const hasValidProd = b.productId && realIds.has(String(b.productId));
    const hasValidSku = b.assignedProductSku && realSkus.has(String(b.assignedProductSku).trim().toUpperCase());
    const storeLinks = toLocationArray(b.linkedStoreLocations || b.linkedStoreLocation || b.mainStoreLocationCode || b.mainStoreLocation);
    const stockLinks = toLocationArray(b.linkedStockRoom || b.stockRoomLocation || b.stockRoomLocationCode);
    return {
      ...b,
      productId: validProductIds[0] || (hasValidProd ? b.productId : null),
      assignedProductSku: validProductSkus[0] || (hasValidSku ? b.assignedProductSku : null),
      productIds: validProductIds.length > 0 ? validProductIds : (hasValidProd ? [b.productId] : []),
      assignedProductSkus: validProductSkus.length > 0 ? validProductSkus : (hasValidSku ? [b.assignedProductSku] : []),
      linkedStoreLocations: storeLinks,
      linkedStoreLocation: storeLinks.join(', '),
      mainStoreLocationCode: storeLinks.join(', '),
      linkedStockRoom: stockLinks.join(', '),
      stockRoomLocation: stockLinks.join(', '),
      stockRoomLocationCode: stockLinks.join(', '),
    };
  }).filter(Boolean);

  const cleanLocationCodes = (Array.isArray(state.locationCodes) ? state.locationCodes : []).map((l) => {
    if (!l) return null;
    const rawIds = Array.isArray(l.productIds) ? l.productIds : (l.productId ? [l.productId] : []);
    const validProductIds = rawIds.filter((pid) => realIds.has(String(pid)));
    const rawSkus = Array.isArray(l.assignedProductSkus)
      ? l.assignedProductSkus
      : (Array.isArray(l.assignedProducts) ? l.assignedProducts : (l.assignedProductSku ? [l.assignedProductSku] : []));
    const validProductSkus = rawSkus.filter((sku) => realSkus.has(String(sku).trim().toUpperCase()));

    const hasValidProd = l.productId && realIds.has(String(l.productId));
    const hasValidSku = l.assignedProductSku && realSkus.has(String(l.assignedProductSku).trim().toUpperCase());
    const storeLinks = toLocationArray(l.linkedStoreLocations || l.linkedStoreLocation || l.mainStoreLocationCode || l.mainStoreLocation);
    const stockLinks = toLocationArray(l.linkedStockRoom || l.stockRoomLocation || l.stockRoomLocationCode);
    return {
      ...l,
      productId: validProductIds[0] || (hasValidProd ? l.productId : null),
      assignedProductSku: validProductSkus[0] || (hasValidSku ? l.assignedProductSku : null),
      productIds: validProductIds.length > 0 ? validProductIds : (hasValidProd ? [l.productId] : []),
      assignedProductSkus: validProductSkus.length > 0 ? validProductSkus : (hasValidSku ? [l.assignedProductSku] : []),
      assignedProducts: validProductSkus.length > 0 ? validProductSkus : (hasValidSku ? [l.assignedProductSku] : []),
      linkedStoreLocations: storeLinks,
      linkedStoreLocation: storeLinks.join(', '),
      mainStoreLocationCode: storeLinks.join(', '),
      linkedStockRoom: stockLinks.join(', '),
      stockRoomLocation: stockLinks.join(', '),
      stockRoomLocationCode: stockLinks.join(', '),
    };
  }).filter(Boolean);

  const cleanMappings = (Array.isArray(state.mappings) ? state.mappings : []).filter(
    (m) => !m.productId || realIds.has(String(m.productId))
  );

  const base = {
    ...state,
    zones: Array.isArray(state.zones) ? state.zones : [],
    tables: Array.isArray(state.tables) ? state.tables : [],
    floors: Array.isArray(state.floors) ? state.floors : [],
    blocks: cleanBlocks,
    products: realProducts,
    mappings: cleanMappings,
    locationCodes: cleanLocationCodes,
  };

  return reconcileLocationCodesWithPlanogram(base);
};

export function reconcileLocationCodesWithPlanogram(state) {
  if (!state || typeof state !== 'object') return state;
  const zones = Array.isArray(state.zones) ? [...state.zones] : [];
  const tables = Array.isArray(state.tables) ? [...state.tables] : [];
  const floors = Array.isArray(state.floors) ? [...state.floors] : [];
  const blocks = Array.isArray(state.blocks) ? [...state.blocks] : [];
  const mappings = Array.isArray(state.mappings) ? [...state.mappings] : [];

  // Gather all location codes from state + localStorage 'bgs-stock-location-codes'
  let localStockLocs = [];
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('bgs-stock-location-codes');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) localStockLocs = parsed;
      }
    }
  } catch {}

  const locCodeMap = new Map();
  for (const l of localStockLocs) {
    if (l && (l.code || l.fullCode)) {
      locCodeMap.set((l.code || l.fullCode).trim().toUpperCase(), l);
    }
  }
  if (Array.isArray(state.locationCodes)) {
    for (const l of state.locationCodes) {
      if (l && (l.code || l.fullCode)) {
        const key = (l.code || l.fullCode).trim().toUpperCase();
        locCodeMap.set(key, { ...(locCodeMap.get(key) || {}), ...l });
      }
    }
  }

  const allLocCodes = Array.from(locCodeMap.values());

  for (const loc of allLocCodes) {
    const cleanCode = (loc.code || loc.fullCode || '').trim();
    if (!cleanCode) continue;

    const area = locationArea(loc);

    // 1. Ensure Zone
    const rawZone = (loc.zone || (area === 'STOCK_ROOM' ? 'SR-GRC' : 'GRC')).trim().toUpperCase();
    const zoneCode = area === 'STOCK_ROOM' && !rawZone.startsWith('SR-') ? `SR-${rawZone}` : rawZone;
    let zone = zones.find(
      (z) => z.area === area && (
        (z.code || '').toUpperCase() === zoneCode ||
        (z.code || '').toUpperCase() === rawZone ||
        (z.code || '').toUpperCase().replace(/^SR-/, '') === rawZone.replace(/^SR-/, '')
      )
    );
    if (!zone) {
      const zNum = zones.length + 1;
      zone = {
        id: `zone-${zoneCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${zNum}`,
        code: zoneCode,
        number: zNum,
        nameEn: loc.zoneName || (area === 'STOCK_ROOM' ? 'Stock Room Reserve' : 'Main Store Zone'),
        nameKm: loc.zoneNameKm || loc.zoneName || (area === 'STOCK_ROOM' ? 'ឃ្លាំងស្តុកបម្រុង' : 'តំបន់ហាង'),
        area,
        icon: area === 'STOCK_ROOM' ? '📦' : '📍',
        color: area === 'STOCK_ROOM' ? '#a855f7' : '#77BC1F',
        bg: area === 'STOCK_ROOM' ? 'rgba(168, 85, 247, 0.12)' : 'rgba(119, 188, 31, 0.12)',
      };
      zones.push(zone);
    }

    // 2. Ensure Table / Rack
    let aisleCode = (loc.aisle || loc.round || '').trim().toUpperCase();
    if (!aisleCode || aisleCode === 'A01') {
      const rMatch = cleanCode.match(/^(R\d+)/i);
      if (rMatch) aisleCode = rMatch[1].toUpperCase();
      else if (area === 'STOCK_ROOM') aisleCode = 'RACK-01';
      else aisleCode = 'A01';
    }
    let table = tables.find(
      (t) => t.zoneId === zone.id && (
        (t.code || '').toUpperCase() === aisleCode ||
        (t.round || '').toUpperCase() === aisleCode ||
        (t.nameEn || '').toUpperCase() === `RACK ${aisleCode}` ||
        (t.nameEn || '').toUpperCase() === `AISLE ${aisleCode}`
      )
    );
    if (!table) {
      const tNum = tables.filter((t) => t.zoneId === zone.id).length + 1;
      table = {
        id: `tbl-${zone.id}-${aisleCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        zoneId: zone.id,
        number: tNum,
        code: aisleCode,
        round: aisleCode,
        side: loc.side || (area === 'STOCK_ROOM' ? 'BOTH' : 'L'),
        nameEn: area === 'STOCK_ROOM' ? `Rack ${aisleCode}` : `Aisle ${aisleCode}`,
        nameKm: area === 'STOCK_ROOM' ? `ធ្នើរ ${aisleCode}` : `ជួរ ${aisleCode}`,
      };
      tables.push(table);
    }

    // 3. Ensure Floor / Level
    let bayCode = (area === 'STOCK_ROOM'
      ? (loc.bay || loc.block || loc.shelf || '')
      : (loc.shelf || loc.bay || loc.block || '')
    ).trim().toUpperCase();
    if (!bayCode || bayCode === 'S01' || bayCode === 'B01') {
      const gMatch = cleanCode.match(/-(G\d+|B\d+)/i);
      const rMatch = cleanCode.match(/-(R\d+)/i);
      const sMatch = cleanCode.match(/-(S\d+|L\d+)/i);
      if (gMatch) bayCode = gMatch[1].toUpperCase();
      else if (rMatch && area === 'STOCK_ROOM') bayCode = rMatch[1].toUpperCase();
      else if (sMatch) bayCode = sMatch[1].toUpperCase();
      else if (area === 'STOCK_ROOM') bayCode = 'R1';
      else bayCode = 'B01';
    }

    if (area === 'STOCK_ROOM') {
      if (/^G(\d+)$/i.test(bayCode)) bayCode = 'R' + RegExp.$1;
      else if (/^LVL-?(\d+)$/i.test(bayCode)) bayCode = 'R' + RegExp.$1;
      else if (!bayCode.startsWith('R') && /^\d+$/.test(bayCode)) bayCode = 'R' + bayCode;
    }

    let floor = floors.find(
      (f) => f.tableId === table.id && (
        (f.code || '').toUpperCase() === bayCode ||
        (f.blockName || '').toUpperCase() === bayCode ||
        (f.nameEn || '').toUpperCase() === `LEVEL ${bayCode}` ||
        (f.nameEn || '').toUpperCase() === `BAY ${bayCode}`
      )
    );
    if (!floor) {
      const fNum = floors.filter((f) => f.tableId === table.id).length + 1;
      floor = {
        id: `flr-${table.id}-${bayCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        tableId: table.id,
        number: fNum,
        code: bayCode,
        blockName: bayCode,
        nameEn: area === 'STOCK_ROOM' ? `Level ${bayCode}` : `Bay ${bayCode}`,
        nameKm: area === 'STOCK_ROOM' ? `ជាន់ ${bayCode}` : `ប្លុក ${bayCode}`,
      };
      floors.push(floor);
    }

    // 4. Ensure Block
    let block = blocks.find(
      (b) => (b.code || '').toUpperCase() === cleanCode.toUpperCase() ||
             (b.locationCode || '').toUpperCase() === cleanCode.toUpperCase()
    );
    if (!block) {
      const bNum = blocks.filter((b) => b.floorId === floor.id).length + 1;
        const resolvedStoreLinks = toLocationArray(loc.linkedStoreLocations || loc.linkedStoreLocation);
        const resolvedStockLinks = toLocationArray(loc.linkedStockRoom || loc.stockRoomLocation);
        block = {
          area,
          id: loc.blockId || `blk-${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          floorId: floor.id,
          number: bNum,
          code: cleanCode,
          locationCode: cleanCode,
          barcode: loc.barcode || cleanCode,
          cell: loc.shelf || loc.cell || 'S01',
          position: loc.position || 'P01',
          categoryDesc: loc.categoryDesc || '',
          categoryEn: loc.categoryEn || loc.categoryDesc || '',
          categoryKm: loc.categoryKm || '',
          linkedStoreLocation: resolvedStoreLinks.join(', '),
          linkedStoreLocations: resolvedStoreLinks,
          mainStoreLocationCode: resolvedStoreLinks.join(', '),
          linkedStockRoom: resolvedStockLinks.join(', '),
          stockRoomLocation: resolvedStockLinks.join(', '),
          stockRoomLocationCode: resolvedStockLinks.join(', '),
          productId: loc.productId || null,
        };
        blocks.push(block);
      } else {
        block.floorId = floor.id;
        block.area = area;
        block.barcode = loc.barcode || block.barcode || cleanCode;
        if (loc.categoryDesc) block.categoryDesc = loc.categoryDesc;
        if (loc.categoryEn) block.categoryEn = loc.categoryEn;
        if (loc.categoryKm) block.categoryKm = loc.categoryKm;
        if (loc.linkedStoreLocation !== undefined || loc.linkedStoreLocations !== undefined || loc.mainStoreLocationCode !== undefined) {
          const links = toLocationArray(
            loc.linkedStoreLocations !== undefined
              ? loc.linkedStoreLocations
              : loc.linkedStoreLocation || loc.mainStoreLocationCode || loc.mainStoreLocation
          );
          block.linkedStoreLocations = links;
          block.linkedStoreLocation = links.join(', ');
          block.mainStoreLocationCode = links.join(', ');
        }
        if (loc.linkedStockRoom !== undefined || loc.stockRoomLocation !== undefined || loc.stockRoomLocationCode !== undefined) {
          const links = toLocationArray(
            loc.linkedStockRoom !== undefined
              ? loc.linkedStockRoom
              : loc.stockRoomLocation || loc.stockRoomLocationCode
          );
          block.linkedStockRoom = links.join(', ');
          block.stockRoomLocation = links.join(', ');
          block.stockRoomLocationCode = links.join(', ');
        }
        if (loc.productId && !block.productId) block.productId = loc.productId;
      }

      // 5. Connect Refill Mappings
      if (area === 'STOCK_ROOM') {
        const linkedList = toLocationArray(loc.linkedStoreLocations || loc.linkedStoreLocation);
      for (const storeCode of linkedList) {
        const storeBlock = blocks.find(
          (sb) => (sb.code || '').toUpperCase() === storeCode.toUpperCase() ||
                  (sb.locationCode || '').toUpperCase() === storeCode.toUpperCase()
        );
        if (storeBlock) {
          const mapExists = mappings.some(
            (m) => m.stockBlockId === block.id && m.storeBlockId === storeBlock.id
          );
          if (!mapExists) {
            mappings.push({
              id: `map-${storeBlock.id}-${block.id}`,
              code: `MS-${mappings.length + 1}`,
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
  }

  return {
    ...state,
    zones,
    tables,
    floors,
    blocks,
    mappings,
    locationCodes: allLocCodes,
  };
}

const loadInitial = () => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isDB(parsed)) {
        const sanitized = sanitizeDbState(parsed);
        localStorage.setItem(KEY, JSON.stringify(sanitized));
        localStorage.setItem('store_mapping_db', JSON.stringify(sanitized));
        return sanitized;
      }
    }
  } catch {
    /* fallback */
  }
  return emptyDB();
};

/**
 * Background synchronizer that compares previous and next local DB snapshots
 * and issues corresponding REST API calls to Spring Boot.
 */
async function syncChangesToBackend(prev, next) {
  try {
    // 1. Blocks: Product Assignment
    const changedBlocks = next.blocks.filter((nb) => {
      const ob = prev.blocks.find((b) => b.id === nb.id);
      return ob && ob.productId !== nb.productId;
    });
    for (const b of changedBlocks) {
      await api.setBlockProduct(b.id, b.productId || null).catch((e) => console.warn('Sync block product:', e));
      const targetLoc = (next.locationCodes || []).find((l) =>
        l.blockId === b.id || l.code === b.code || l.code === b.locationCode
      );
      if (targetLoc && targetLoc.id) {
        await api.updateLocationCode(targetLoc.id, {
          ...targetLoc,
          productId: b.productId || null,
        }).catch(() => null);
      }
    }

    // 2. Products added / updated / deleted
    const addedProds = next.products.filter((np) => !prev.products.some((op) => op.id === np.id));
    for (const p of addedProds) {
      await api.saveProduct(p).catch((e) => console.warn('Sync add product:', e));
    }

    const updatedProds = next.products.filter((np) => {
      const op = prev.products.find((p) => p.id === np.id);
      return op && (op.sku !== np.sku || op.nameEn !== np.nameEn || op.nameKm !== np.nameKm);
    });
    for (const p of updatedProds) {
      await api.saveProduct(p).catch((e) => console.warn('Sync update product:', e));
    }

    const deletedProds = prev.products.filter((op) => !next.products.some((np) => np.id === op.id));
    for (const p of deletedProds) {
      await api.deleteProduct(p.id).catch((e) => console.warn('Sync delete product:', e));
    }

    // 3. Mappings added / deleted
    const addedMaps = next.mappings.filter((nm) => !prev.mappings.some((om) => om.id === nm.id));
    for (const m of addedMaps) {
      await api.createMapping(m.storeBlockId, m.stockBlockId).catch((e) => console.warn('Sync add mapping:', e));
    }

    const deletedMaps = prev.mappings.filter((om) => !next.mappings.some((nm) => nm.id === om.id));
    for (const m of deletedMaps) {
      await api.deleteMapping(m.id).catch((e) => console.warn('Sync delete mapping:', e));
    }

    // 4. Structure: Zones
    const addedZones = next.zones.filter((nz) => !prev.zones.some((oz) => oz.id === nz.id));
    for (const z of addedZones) {
      await api.addZone(z.area).catch((e) => console.warn('Sync add zone:', e));
    }
    const updatedZones = next.zones.filter((nz) => {
      const oz = prev.zones.find((z) => z.id === nz.id);
      return oz && (oz.nameEn !== nz.nameEn || oz.nameKm !== nz.nameKm);
    });
    for (const z of updatedZones) {
      await api.renameZone(z.id, z.nameEn, z.nameKm).catch((e) => console.warn('Sync rename zone:', e));
    }
    const deletedZones = prev.zones.filter((oz) => !next.zones.some((nz) => nz.id === oz.id));
    for (const z of deletedZones) {
      await api.deleteZone(z.id).catch((e) => console.warn('Sync delete zone:', e));
    }

    // 5. Structure: Tables
    const addedTables = next.tables.filter((nt) => !prev.tables.some((ot) => ot.id === nt.id));
    for (const t of addedTables) {
      await api.addTable(t.zoneId).catch((e) => console.warn('Sync add table:', e));
    }
    const updatedTables = next.tables.filter((nt) => {
      const ot = prev.tables.find((t) => t.id === nt.id);
      return ot && (ot.nameEn !== nt.nameEn || ot.nameKm !== nt.nameKm);
    });
    for (const t of updatedTables) {
      await api.renameTable(t.id, t.nameEn, t.nameKm).catch((e) => console.warn('Sync rename table:', e));
    }
    const deletedTables = prev.tables.filter((ot) => !next.tables.some((nt) => nt.id === ot.id));
    for (const t of deletedTables) {
      await api.deleteTable(t.id).catch((e) => console.warn('Sync delete table:', e));
    }

    // 6. Structure: Floors
    const addedFloors = next.floors.filter((nf) => !prev.floors.some((of) => of.id === nf.id));
    for (const f of addedFloors) {
      await api.addFloor(f.tableId).catch((e) => console.warn('Sync add floor:', e));
    }
    const deletedFloors = prev.floors.filter((of) => !next.floors.some((nf) => nf.id === of.id));
    for (const f of deletedFloors) {
      await api.deleteFloor(f.id).catch((e) => console.warn('Sync delete floor:', e));
    }

    // 7. Structure: Blocks
    const addedBlocks = next.blocks.filter((nb) => !prev.blocks.some((ob) => ob.id === nb.id));
    for (const b of addedBlocks) {
      await api.addBlock(b.floorId).catch((e) => console.warn('Sync add block:', e));
    }
    const deletedBlocks = prev.blocks.filter((ob) => !next.blocks.some((nb) => nb.id === ob.id));
    for (const b of deletedBlocks) {
      await api.deleteBlock(b.id).catch((e) => console.warn('Sync delete block:', e));
    }
  } catch (err) {
    console.warn('Backend sync diff error:', err);
  }
}

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [db, setDb] = useState(loadInitial);
  const [isBackendConnected, setIsBackendConnected] = useState(false);
  const [backendLastSync, setBackendLastSync] = useState(null);

  // Sync state from backend on mount or when requested
  const refreshFromBackend = useCallback(async () => {
    try {
      const remoteState = await api.getState();
      // Current backends already include locations in the mapping snapshot.
      const remoteLocations = Array.isArray(remoteState?.locationCodes)
        ? remoteState.locationCodes
        : await api.getLocationCodes().catch(() => null);

      if (remoteState && Array.isArray(remoteState.zones)) {
        setDb((prev) => {
          const hasRemoteStructure = remoteState.zones.length > 0;

          // Gather all location codes from backend locations, mapping state, and local storage
          const backendLocCodes = Array.isArray(remoteLocations) && remoteLocations.length > 0
            ? remoteLocations
            : Array.isArray(remoteState.locationCodes) && remoteState.locationCodes.length > 0
            ? remoteState.locationCodes
            : [];

          let localStockLocs = [];
          try {
            if (typeof localStorage !== 'undefined') {
              const raw = localStorage.getItem('bgs-stock-location-codes');
              if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) localStockLocs = parsed;
              }
            }
          } catch {}

          const locMap = new Map();
          for (const l of localStockLocs) {
            if (l && (l.code || l.fullCode)) locMap.set((l.code || l.fullCode).trim().toUpperCase(), l);
          }
          if (Array.isArray(prev?.locationCodes)) {
            for (const l of prev.locationCodes) {
              if (l && (l.code || l.fullCode)) {
                const k = (l.code || l.fullCode).trim().toUpperCase();
                locMap.set(k, { ...(locMap.get(k) || {}), ...l });
              }
            }
          }
          for (const l of backendLocCodes) {
            if (l && (l.code || l.fullCode)) {
              const k = (l.code || l.fullCode).trim().toUpperCase();
              locMap.set(k, { ...(locMap.get(k) || {}), ...l });
            }
          }

          const combinedLocCodes = Array.from(locMap.values());

          const merged = {
            zones: hasRemoteStructure ? remoteState.zones : prev?.zones || [],
            tables: hasRemoteStructure ? (remoteState.tables || []) : prev?.tables || [],
            floors: hasRemoteStructure ? (remoteState.floors || []) : prev?.floors || [],
            blocks: hasRemoteStructure ? (remoteState.blocks || []) : prev?.blocks || [],
            products: remoteState.products || prev?.products || [],
            mappings: hasRemoteStructure ? (remoteState.mappings || []) : prev?.mappings || [],
            locationCodes: combinedLocCodes,
            rawCodeCount: remoteState.rawCodeCount || prev?.rawCodeCount,
            rawExcelRows: remoteState.rawExcelRows || prev?.rawExcelRows,
            rawSheetName: remoteState.rawSheetName || prev?.rawSheetName,
          };

          const cleanDb = sanitizeDbState(merged);
          return cleanDb;
        });
        setIsBackendConnected(true);
        setBackendLastSync(new Date().toISOString());
      } else if (remoteState) {
        setIsBackendConnected(true);
      }
    } catch (e) {
      // Backend unavailable or starting - keep local storage
      setIsBackendConnected(false);
    }
  }, []);

  useEffect(() => {
    refreshFromBackend();
  }, [refreshFromBackend]);

  // Real-time synchronization when stock room locations are created/edited in Stock module
  useEffect(() => {
    const handleStockUpdated = (e) => {
      const updatedList = e?.detail;
      setDb((prev) => {
        let listToMerge = Array.isArray(updatedList) ? updatedList : [];
        if (listToMerge.length === 0) {
          try {
            const raw = localStorage.getItem('bgs-stock-location-codes');
            if (raw) listToMerge = JSON.parse(raw);
          } catch {}
        }
        const locMap = new Map();
        for (const l of prev?.locationCodes || []) {
          if (l && (l.code || l.fullCode)) locMap.set((l.code || l.fullCode).trim().toUpperCase(), l);
        }
        for (const l of listToMerge) {
          if (l && (l.code || l.fullCode)) {
            const k = (l.code || l.fullCode).trim().toUpperCase();
            locMap.set(k, { ...(locMap.get(k) || {}), ...l });
          }
        }
        const next = {
          ...prev,
          locationCodes: Array.from(locMap.values()),
        };
        const cleanDb = sanitizeDbState(next);
        return cleanDb;
      });
    };

    const handleDbUpdated = (e) => {
      const newDb = e?.detail;
      if (newDb && isDB(newDb)) {
        setDb((prev) => {
          const cleanDb = sanitizeDbState({ ...prev, ...newDb });
          return cleanDb;
        });
      }
    };

    window.addEventListener('stock_locations_updated', handleStockUpdated);
    window.addEventListener('store_mapping_db_updated', handleDbUpdated);
    return () => {
      window.removeEventListener('stock_locations_updated', handleStockUpdated);
      window.removeEventListener('store_mapping_db_updated', handleDbUpdated);
    };
  }, []);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(db);
      localStorage.setItem(KEY, serialized);
      localStorage.setItem('store_mapping_db', serialized);
    } catch (err) {
      console.warn('Could not persist mapping cache:', err);
    }
  }, [db]);

  // Synchronous + optimistic pure reducer with automatic backend API diff-sync
  const act = useCallback(
    (fn) => {
      const prevDb = db;
      const r = fn(prevDb);
      if (r.error) return r.error;
      setDb(r.db);

      // Asynchronously synchronize with backend when connected
      if (isBackendConnected) {
        syncChangesToBackend(prevDb, r.db);
      }
      return null;
    },
    [db, isBackendConnected],
  );

  // ==========================================
  // Explicit Async Entity API Actions
  // ==========================================

  const assignProductToBlock = useCallback(
    async (blockId, productId, options = {}) => {
      const isAppend = options.replace !== true;
      const removePid = options.removeProductId || (productId === null ? null : undefined);

      let nextPrimaryProductId = productId;
      let nextPrimarySku = null;

      // Optimistic update in db
      setDb((prev) => {
        const prod = productId ? prev.products.find((p) => String(p.id) === String(productId) || String(p.sku) === String(productId)) : null;
        const prodId = prod ? prod.id : productId;
        const prodSku = prod?.sku || null;

        const rawBlockIdStr = String(blockId || '').trim();
        const cleanBlockIdStr = rawBlockIdStr.toUpperCase();
        const strippedId = cleanBlockIdStr.replace(/^LOC-/, '');

        const targetBlock = prev.blocks.find(
          (b) => b.id === blockId ||
                 String(b.code || '').toUpperCase() === cleanBlockIdStr ||
                 String(b.locationCode || '').toUpperCase() === cleanBlockIdStr ||
                 String(b.code || '').toUpperCase() === strippedId ||
                 String(b.locationCode || '').toUpperCase() === strippedId
        );
        const targetCode = (targetBlock?.code || targetBlock?.locationCode || strippedId || cleanBlockIdStr).trim().toUpperCase();

        const updatedBlocks = prev.blocks.map((b) => {
          const bCode = String(b.code || b.locationCode || '').trim().toUpperCase();
          const isBlockTarget = b.id === blockId || bCode === cleanBlockIdStr || bCode === targetCode;
          if (!isBlockTarget) return b;

          const curIds = Array.isArray(b.productIds) ? [...b.productIds] : (b.productId ? [b.productId] : []);
          const curSkus = Array.isArray(b.assignedProductSkus) ? [...b.assignedProductSkus] : (b.assignedProductSku ? [b.assignedProductSku] : []);

          let newIds;
          let newSkus;

          if (prodId) {
            if (isAppend) {
              newIds = curIds.includes(prodId) ? curIds : [...curIds, prodId];
              newSkus = prodSku && !curSkus.includes(prodSku) ? [...curSkus, prodSku] : curSkus;
            } else {
              newIds = [prodId];
              newSkus = prodSku ? [prodSku] : [];
            }
          } else if (removePid) {
            newIds = curIds.filter((id) => String(id) !== String(removePid));
            newSkus = curSkus.filter((sku) => {
              const matchedProd = prev.products.find((p) => String(p.id) === String(removePid));
              return !matchedProd || String(sku) !== String(matchedProd.sku);
            });
          } else {
            // Clear all
            newIds = [];
            newSkus = [];
          }

          nextPrimaryProductId = newIds[0] || null;
          nextPrimarySku = newSkus[0] || null;

          return {
            ...b,
            productId: nextPrimaryProductId,
            assignedProductSku: nextPrimarySku,
            productIds: newIds,
            assignedProductSkus: newSkus,
            assignedProducts: newSkus,
          };
        });

        const updatedLocs = (prev.locationCodes || []).map((loc) => {
          const lId = String(loc.id || '').trim().toUpperCase();
          const lCode = String(loc.code || loc.fullCode || '').trim().toUpperCase();
          const isTarget =
            loc.blockId === blockId ||
            lId === cleanBlockIdStr ||
            lCode === cleanBlockIdStr ||
            lCode === targetCode ||
            (targetBlock && (loc.blockId === targetBlock.id || lCode === String(targetBlock.code || targetBlock.locationCode || '').toUpperCase()));
          if (!isTarget) return loc;

          const curIds = Array.isArray(loc.productIds) ? [...loc.productIds] : (loc.productId ? [loc.productId] : []);
          const curSkus = Array.isArray(loc.assignedProductSkus) ? [...loc.assignedProductSkus] : (Array.isArray(loc.assignedProducts) ? [...loc.assignedProducts] : (loc.assignedProductSku ? [loc.assignedProductSku] : []));

          let newIds;
          let newSkus;

          if (prodId) {
            if (isAppend) {
              newIds = curIds.includes(prodId) ? curIds : [...curIds, prodId];
              newSkus = prodSku && !curSkus.includes(prodSku) ? [...curSkus, prodSku] : curSkus;
            } else {
              newIds = [prodId];
              newSkus = prodSku ? [prodSku] : [];
            }
          } else if (removePid) {
            newIds = curIds.filter((id) => String(id) !== String(removePid));
            newSkus = curSkus.filter((sku) => {
              const matchedProd = prev.products.find((p) => String(p.id) === String(removePid));
              return !matchedProd || String(sku) !== String(matchedProd.sku);
            });
          } else {
            newIds = [];
            newSkus = [];
          }

          return {
            ...loc,
            productId: newIds[0] || null,
            assignedProductSku: newSkus[0] || null,
            productIds: newIds,
            assignedProductSkus: newSkus,
            assignedProducts: newSkus,
          };
        });

        // Also update product entity so product and location code link to each other
        const locTarget = (prev.locationCodes || []).find((loc) => {
          const lId = String(loc.id || '').trim().toUpperCase();
          const lCode = String(loc.code || loc.fullCode || '').trim().toUpperCase();
          return loc.blockId === blockId || lId === cleanBlockIdStr || lCode === cleanBlockIdStr || lCode === targetCode;
        });
        const assignedLocCode = locTarget?.code || locTarget?.fullCode || targetCode;
        const locArea = (locTarget?.area || targetBlock?.area || 'STORE').toUpperCase();

        const updatedProducts = (prev.products || []).map((p) => {
          const isMatch = prodId && (String(p.id) === String(prodId) || (prodSku && String(p.sku).toUpperCase() === String(prodSku).toUpperCase()));
          if (isMatch) {
            const curLocs = Array.isArray(p.locations) ? [...p.locations] : (p.locationCode ? [p.locationCode] : []);
            if (assignedLocCode && !curLocs.map((x) => String(x).toUpperCase()).includes(assignedLocCode.toUpperCase())) {
              curLocs.push(assignedLocCode);
            }
            return {
              ...p,
              locationCode: assignedLocCode || p.locationCode,
              location: assignedLocCode || p.location,
              locations: curLocs,
              ...(locArea === 'WAREHOUSE' ? { warehouseLocationCode: assignedLocCode, warehouseLocation: assignedLocCode } : {}),
              ...(locArea === 'STOCK_ROOM' ? { stockRoomLocationCode: assignedLocCode, stockRoomLocation: assignedLocCode } : {}),
              ...(locArea === 'STORE' ? { mainStoreLocationCode: assignedLocCode, mainStoreLocation: assignedLocCode } : {}),
            };
          } else if (removePid && (String(p.id) === String(removePid) || (prodSku && String(p.sku).toUpperCase() === String(prodSku).toUpperCase()))) {
            const curLocs = Array.isArray(p.locations) ? p.locations.filter((x) => String(x).toUpperCase() !== assignedLocCode.toUpperCase()) : [];
            return {
              ...p,
              locationCode: p.locationCode && String(p.locationCode).toUpperCase() === assignedLocCode.toUpperCase() ? (curLocs[0] || null) : p.locationCode,
              locations: curLocs,
              ...(p.warehouseLocationCode && String(p.warehouseLocationCode).toUpperCase() === assignedLocCode.toUpperCase() ? { warehouseLocationCode: null, warehouseLocation: null } : {}),
              ...(p.stockRoomLocationCode && String(p.stockRoomLocationCode).toUpperCase() === assignedLocCode.toUpperCase() ? { stockRoomLocationCode: null, stockRoomLocation: null } : {}),
              ...(p.mainStoreLocationCode && String(p.mainStoreLocationCode).toUpperCase() === assignedLocCode.toUpperCase() ? { mainStoreLocationCode: null, mainStoreLocation: null } : {}),
            };
          }
          return p;
        });

        const next = { ...prev, blocks: updatedBlocks, locationCodes: updatedLocs, products: updatedProducts };

        // Keep localStorage bgs-stock-location-codes and bgs-stock-products synced
        if (typeof localStorage !== 'undefined') {
          try {
            const rawStock = localStorage.getItem('bgs-stock-location-codes');
            if (rawStock) {
              const stockLocs = JSON.parse(rawStock);
              if (Array.isArray(stockLocs)) {
                const updatedStockLocs = stockLocs.map((sl) => {
                  const slId = String(sl.id || '').trim().toUpperCase();
                  const slCode = String(sl.code || sl.fullCode || '').trim().toUpperCase();
                  const isSlTarget =
                    sl.id === blockId ||
                    sl.blockId === blockId ||
                    slId === cleanBlockIdStr ||
                    slCode === cleanBlockIdStr ||
                    slCode === targetCode ||
                    (targetBlock && (sl.code === targetBlock.code || sl.fullCode === targetBlock.code));
                  if (isSlTarget) {
                    const curIds = Array.isArray(sl.productIds) ? [...sl.productIds] : (sl.productId ? [sl.productId] : []);
                    const curSkus = Array.isArray(sl.assignedProducts) ? [...sl.assignedProducts] : (Array.isArray(sl.assignedProductSkus) ? [...sl.assignedProductSkus] : (sl.assignedProductSku ? [sl.assignedProductSku] : []));
                    let newIds = prodId ? (isAppend ? (curIds.includes(prodId) ? curIds : [...curIds, prodId]) : [prodId]) : (removePid ? curIds.filter((id) => String(id) !== String(removePid)) : []);
                    let newSkus = prodSku ? (isAppend ? (curSkus.includes(prodSku) ? curSkus : [...curSkus, prodSku]) : [prodSku]) : (removePid ? curSkus.filter((s) => s !== prodSku) : []);
                    return {
                      ...sl,
                      productId: newIds[0] || null,
                      assignedProductSku: newSkus[0] || null,
                      productIds: newIds,
                      assignedProducts: newSkus,
                      assignedProductSkus: newSkus,
                    };
                  }
                  return sl;
                });
                localStorage.setItem('bgs-stock-location-codes', JSON.stringify(updatedStockLocs));
              }
            }

            const rawProds = localStorage.getItem('bgs-stock-products');
            if (rawProds && prodId) {
              const stockProds = JSON.parse(rawProds);
              if (Array.isArray(stockProds)) {
                const updatedStockProds = stockProds.map((sp) => {
                  if (String(sp.id) === String(prodId) || (prodSku && String(sp.sku).toUpperCase() === String(prodSku).toUpperCase())) {
                    const curLocs = Array.isArray(sp.locations) ? [...sp.locations] : (sp.locationCode ? [sp.locationCode] : []);
                    if (assignedLocCode && !curLocs.map((x) => String(x).toUpperCase()).includes(assignedLocCode.toUpperCase())) {
                      curLocs.push(assignedLocCode);
                    }
                    return {
                      ...sp,
                      locationCode: assignedLocCode || sp.locationCode,
                      location: assignedLocCode || sp.location,
                      locations: curLocs,
                      ...(locArea === 'WAREHOUSE' ? { warehouseLocationCode: assignedLocCode, warehouseLocation: assignedLocCode } : {}),
                      ...(locArea === 'STOCK_ROOM' ? { stockRoomLocationCode: assignedLocCode, stockRoomLocation: assignedLocCode } : {}),
                      ...(locArea === 'STORE' ? { mainStoreLocationCode: assignedLocCode, mainStoreLocation: assignedLocCode } : {}),
                    };
                  }
                  return sp;
                });
                localStorage.setItem('bgs-stock-products', JSON.stringify(updatedStockProds));
              }
            }
          } catch {}
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('products_updated'));
          window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updatedLocs }));
          window.dispatchEvent(new Event('storage'));
        }

        return next;
      });

      if (isBackendConnected) {
        try {
          const res = await api.setBlockProduct(blockId, nextPrimaryProductId || null).catch(() => null);

          // Also synchronize LocationCode entity in backend if one exists
          const rawBlockIdStr = String(blockId || '').trim();
          const cleanBlockIdStr = rawBlockIdStr.toUpperCase();
          const strippedId = cleanBlockIdStr.replace(/^LOC-/, '');
          const targetBlock = db.blocks.find((b) => b.id === blockId);
          const targetCode = (targetBlock?.code || targetBlock?.locationCode || strippedId || cleanBlockIdStr).trim().toUpperCase();

          let cachedLocs = [];
          try {
            const raw = localStorage.getItem('bgs-stock-location-codes');
            if (raw) cachedLocs = JSON.parse(raw);
          } catch {}

          const targetLoc = (Array.isArray(cachedLocs) && cachedLocs.length > 0 ? cachedLocs : (db.locationCodes || [])).find((l) => {
            const lId = String(l.id || '').trim().toUpperCase();
            const lCode = String(l.code || l.fullCode || '').trim().toUpperCase();
            return (
              l.id === blockId ||
              l.blockId === blockId ||
              lId === cleanBlockIdStr ||
              lCode === cleanBlockIdStr ||
              lCode === targetCode ||
              (targetBlock && (l.code === targetBlock.code || l.code === targetBlock.locationCode))
            );
          });
          if (targetLoc && targetLoc.id) {
            await api.updateLocationCode(targetLoc.id, {
              ...targetLoc,
              productId: nextPrimaryProductId || targetLoc.productId || null,
              assignedProductSku: nextPrimarySku || targetLoc.assignedProductSku || null,
              productIds: targetLoc.productIds,
              assignedProducts: targetLoc.assignedProducts,
              assignedProductSkus: targetLoc.assignedProductSkus,
            }).catch(() => null);
          }

          return { success: true, data: res };
        } catch (err) {
          console.error('API setBlockProduct error:', err);
          await refreshFromBackend();
          return { success: false, error: err.message };
        }
      }
      return { success: true };
    },
    [isBackendConnected, refreshFromBackend, db.blocks, db.locationCodes],
  );

  const unassignProductFromBlock = useCallback(
    async (blockId, productId = null) => {
      return assignProductToBlock(blockId, null, { removeProductId: productId });
    },
    [assignProductToBlock],
  );

  const saveProductEntity = useCallback(
    async (productData) => {
      let savedProduct = null;
      if (isBackendConnected) {
        try {
          savedProduct = await api.saveProduct(productData);
        } catch (err) {
          console.error('API saveProduct error:', err);
          return { success: false, error: err.message };
        }
      }

      setDb((prev) => {
        const pId = productData.id || savedProduct?.id || ('p-' + Date.now());
        const existingIndex = prev.products.findIndex((p) => p.id === pId || p.sku === productData.sku);
        const newProduct = {
          ...(existingIndex >= 0 ? prev.products[existingIndex] : {}),
          ...productData,
          id: pId,
          ...(savedProduct || {}),
        };
        const updatedProducts =
          existingIndex >= 0
            ? prev.products.map((p, idx) => (idx === existingIndex ? newProduct : p))
            : [...prev.products, newProduct];
        const next = { ...prev, products: updatedProducts };
        return next;
      });

      return { success: true, data: savedProduct };
    },
    [isBackendConnected],
  );

  const deleteProductEntity = useCallback(
    async (productId) => {
      if (isBackendConnected) {
        try {
          await api.deleteProduct(productId);
        } catch (err) {
          console.error('API deleteProduct error:', err);
          return { success: false, error: err.message };
        }
      }

      setDb((prev) => {
        const next = {
          ...prev,
          products: prev.products.filter((p) => p.id !== productId),
          blocks: prev.blocks.map((b) => (b.productId === productId ? { ...b, productId: null } : b)),
          locationCodes: (prev.locationCodes || []).map((loc) =>
            loc.productId === productId ? { ...loc, productId: null } : loc,
          ),
        };
        return next;
      });

      return { success: true };
    },
    [isBackendConnected],
  );

  const createMappingEntity = useCallback(
    async (storeBlockId, stockBlockId) => {
      let savedMapping = null;
      if (isBackendConnected) {
        try {
          savedMapping = await api.createMapping(storeBlockId, stockBlockId);
        } catch (err) {
          console.error('API createMapping error:', err);
          return { success: false, error: err.message };
        }
      }

      setDb((prev) => {
        const storeBlock = prev.blocks.find((b) => b.id === storeBlockId);
        const pId = storeBlock?.productId || null;
        const mapId = savedMapping?.id || ('map-' + Date.now());
        const code = savedMapping?.code || ('MS-' + String(prev.mappings.length + 1).padStart(2, '0'));
        const newMapping = {
          id: mapId,
          code,
          storeBlockId,
          stockBlockId,
          productId: pId,
          ...(savedMapping || {}),
        };
        const next = {
          ...prev,
          mappings: [...prev.mappings, newMapping],
          blocks: prev.blocks.map((b) => (b.id === stockBlockId ? { ...b, productId: pId } : b)),
        };
        return next;
      });

      return { success: true, data: savedMapping };
    },
    [isBackendConnected],
  );

  const deleteMappingEntity = useCallback(
    async (mappingId) => {
      if (isBackendConnected) {
        try {
          await api.deleteMapping(mappingId);
        } catch (err) {
          console.error('API deleteMapping error:', err);
          return { success: false, error: err.message };
        }
      }

      setDb((prev) => {
        const next = {
          ...prev,
          mappings: prev.mappings.filter((m) => m.id !== mappingId),
        };
        return next;
      });

      return { success: true };
    },
    [isBackendConnected],
  );

  const saveLocationCodeEntity = useCallback(
    async (locData) => {
      let savedLoc = null;
      if (isBackendConnected) {
        try {
          if (locData.id) {
            savedLoc = await api.updateLocationCode(locData.id, locData);
          } else {
            savedLoc = await api.saveLocationCode(locData);
          }
        } catch (err) {
          console.error('API saveLocationCode error:', err);
          return { success: false, error: err.message };
        }
      }

      setDb((prev) => {
        const locId = locData.id || savedLoc?.id || ('loc-' + Date.now());
        const existingIndex = (prev.locationCodes || []).findIndex(
          (l) => l.id === locId || (locData.code && l.code === locData.code),
        );
        const updatedItem = {
          ...(existingIndex >= 0 ? prev.locationCodes[existingIndex] : {}),
          ...locData,
          id: locId,
          ...(savedLoc || {}),
        };
        const updatedLocs =
          existingIndex >= 0
            ? prev.locationCodes.map((l, i) => (i === existingIndex ? updatedItem : l))
            : [updatedItem, ...(prev.locationCodes || [])];
        const next = { ...prev, locationCodes: updatedLocs };
        const cleanDb = sanitizeDbState(next);
        return cleanDb;
      });

      return { success: true, data: savedLoc };
    },
    [isBackendConnected],
  );

  const deleteLocationCodeEntity = useCallback(
    async (id) => {
      if (isBackendConnected) {
        try {
          await api.deleteLocationCode(id);
        } catch (err) {
          console.error('API deleteLocationCode error:', err);
          return { success: false, error: err.message };
        }
      }

      setDb((prev) => {
        const next = {
          ...prev,
          locationCodes: (prev.locationCodes || []).filter((l) => l.id !== id && l.code !== id),
        };
        const cleanDb = sanitizeDbState(next);
        return cleanDb;
      });

      return { success: true };
    },
    [isBackendConnected],
  );

  const fetchLocationCodeEntity = useCallback(
    async (codeOrId) => {
      if (!codeOrId) return null;
      if (isBackendConnected) {
        try {
          const byCode = await api.getLocationCodeByCode(codeOrId).catch(() => null);
          if (byCode) return byCode;
          return await api.getLocationCode(codeOrId).catch(() => null);
        } catch {}
      }
      return (db.locationCodes || []).find((l) => l.code === codeOrId || l.id === codeOrId) || null;
    },
    [isBackendConnected, db.locationCodes],
  );

  const syncAllToBackend = useCallback(async () => {
    if (!isBackendConnected) return;
    try {
      await api.importState(db);
      await refreshFromBackend();
    } catch (err) {
      console.error('syncAllToBackend error:', err);
    }
  }, [isBackendConnected, db, refreshFromBackend]);

  const reset = useCallback(
    async (targetArea = 'ALL') => {
      const mode = (targetArea || 'ALL').toUpperCase();

      if (mode === 'ALL') {
        try {
          if (isBackendConnected) {
            await api.reset();
          }
        } catch {
          // ignore
        }
        purgeAllOperationalData();
        setDb(emptyDB());
        try {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: [] }));
            window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: emptyDB() }));
            window.dispatchEvent(new Event('storage'));
          }
        } catch {}
        return;
      }

      // Reset specific area: 'STORE' or 'STOCK_ROOM'
      const isStockItem = (item) => {
        if (!item) return false;
        const a = (item.area || '').toUpperCase();
        if (a === 'STOCK_ROOM' || a === 'WAREHOUSE') return true;
        if (a === 'STORE') return false;
        const code = String(item.code || item.fullCode || item.locationCode || '').toUpperCase();
        return code.startsWith('SR-') || code === 'SR-WAREHOUSE' || /^R\d+[-_]/i.test(code) || /^R\d+$/i.test(code);
      };

      const isStoreItem = (item) => {
        if (!item) return false;
        return !isStockItem(item);
      };

      const isTargetItem = (item) => locationArea(item) === mode;

      const targetZoneIds = new Set(db.zones.filter(isTargetItem).map((z) => z.id));
      const targetTableIds = new Set(db.tables.filter((t) => targetZoneIds.has(t.zoneId)).map((t) => t.id));
      const targetFloorIds = new Set(db.floors.filter((f) => targetTableIds.has(f.tableId)).map((f) => f.id));
      const targetBlockIds = new Set(
        db.blocks
          .filter((b) => targetFloorIds.has(b.floorId) || (!db.floors.some(f => f.id === b.floorId) && isTargetItem(b)))
          .map((b) => b.id)
      );

      const newDb = {
        zones: db.zones.filter((z) => !targetZoneIds.has(z.id)),
        tables: db.tables.filter((t) => !targetTableIds.has(t.id)),
        floors: db.floors.filter((f) => !targetFloorIds.has(f.id)),
        blocks: db.blocks.filter((b) => !targetBlockIds.has(b.id)),
        products: db.products || [],
        mappings: (db.mappings || []).filter((m) => !targetBlockIds.has(m.blockId)),
        locationCodes: (db.locationCodes || []).filter((l) => !isTargetItem(l)),
      };

      // Also clean up localStorage bgs-stock-location-codes
      let updatedStockLocs = [];
      try {
        const rawStock = localStorage.getItem('bgs-stock-location-codes');
        if (rawStock) {
          const list = JSON.parse(rawStock);
          if (Array.isArray(list)) {
            updatedStockLocs = list.filter((l) => !isTargetItem(l));
            localStorage.setItem('bgs-stock-location-codes', JSON.stringify(updatedStockLocs));
          }
        }
      } catch (err) {
        console.warn('Error filtering bgs-stock-location-codes:', err);
      }

      setDb(newDb);
      try {
        localStorage.setItem(KEY, JSON.stringify(newDb));
        localStorage.setItem('store_mapping_db', JSON.stringify(newDb));
      } catch (err) {
        console.warn('Error saving filtered db to localStorage:', err);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: newDb }));
        window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updatedStockLocs }));
        window.dispatchEvent(new Event('storage'));
      }

      try {
        if (isBackendConnected) {
          await api.reset(mode);
        }
      } catch {
        // ignore
      }
    },
    [isBackendConnected, db]
  );

  const loadSample = useCallback(async () => {
    try {
      if (isBackendConnected) {
        await api.seed();
        await refreshFromBackend();
        return;
      }
    } catch {
      // ignore
    }
    setDb(seedDB());
  }, [isBackendConnected, refreshFromBackend]);

  const importPlanogram = useCallback(
    async (newDb) => {
      const isStockItem = (item) => {
        if (!item) return false;
        const a = (item.area || '').toUpperCase();
        if (a === 'STOCK_ROOM' || a === 'WAREHOUSE') return true;
        if (a === 'STORE') return false;
        const code = String(item.code || item.fullCode || item.locationCode || '').toUpperCase();
        return code.startsWith('SR-') || code === 'SR-WAREHOUSE' || /^R\d+[-_]/i.test(code) || /^R\d+$/i.test(code);
      };

      const hasStockInNewDb =
        (newDb.zones && newDb.zones.some(isStockItem)) ||
        (newDb.blocks && newDb.blocks.some(isStockItem)) ||
        (newDb.locationCodes && newDb.locationCodes.some(isStockItem));

      let mergedDb = newDb;

      // If imported database has NO stock room items, preserve existing stock room items from current db
      if (!hasStockInNewDb && db) {
        const existingStockZones = (db.zones || []).filter(isStockItem);
        const existingStockZoneIds = new Set(existingStockZones.map((z) => z.id));
        const existingStockTables = (db.tables || []).filter((t) => existingStockZoneIds.has(t.zoneId));
        const existingStockTableIds = new Set(existingStockTables.map((t) => t.id));
        const existingStockFloors = (db.floors || []).filter((f) => existingStockTableIds.has(f.tableId));
        const existingStockFloorIds = new Set(existingStockFloors.map((f) => f.id));
        const existingStockBlocks = (db.blocks || []).filter(
          (b) => existingStockFloorIds.has(b.floorId) || isStockItem(b)
        );
        const existingStockBlockIds = new Set(existingStockBlocks.map((b) => b.id));
        const existingStockLocs = (db.locationCodes || []).filter(isStockItem);
        const existingStockMappings = (db.mappings || []).filter(
          (m) => existingStockBlockIds.has(m.blockId) || existingStockBlockIds.has(m.stockBlockId)
        );

        if (existingStockZones.length > 0 || existingStockBlocks.length > 0 || existingStockLocs.length > 0) {
          mergedDb = {
            ...newDb,
            zones: [...(newDb.zones || []), ...existingStockZones],
            tables: [...(newDb.tables || []), ...existingStockTables],
            floors: [...(newDb.floors || []), ...existingStockFloors],
            blocks: [...(newDb.blocks || []), ...existingStockBlocks],
            locationCodes: [...(newDb.locationCodes || []), ...existingStockLocs],
            mappings: [...(newDb.mappings || []), ...existingStockMappings],
          };
        }
      }

      // Imports of other areas must retain the separate warehouse hierarchy.
      if (!(newDb.zones || []).some(item => locationArea(item) === 'WAREHOUSE') && db) {
        const warehouseZones = (db.zones || []).filter(item => locationArea(item) === 'WAREHOUSE');
        const zoneIds = new Set(warehouseZones.map(item => item.id));
        const warehouseTables = (db.tables || []).filter(item => zoneIds.has(item.zoneId));
        const tableIds = new Set(warehouseTables.map(item => item.id));
        const warehouseFloors = (db.floors || []).filter(item => tableIds.has(item.tableId));
        const floorIds = new Set(warehouseFloors.map(item => item.id));
        const warehouseBlocks = (db.blocks || []).filter(item => floorIds.has(item.floorId));
        const preserved = { zones: warehouseZones, tables: warehouseTables, floors: warehouseFloors, blocks: warehouseBlocks, locationCodes: (db.locationCodes || []).filter(item => locationArea(item) === 'WAREHOUSE') };
        for (const [key, values] of Object.entries(preserved)) {
          const ids = new Set((mergedDb[key] || []).map(item => item.id));
          mergedDb = { ...mergedDb, [key]: [...(mergedDb[key] || []), ...values.filter(item => !ids.has(item.id))] };
        }
      }
      setDb(mergedDb);
      localStorage.setItem(KEY, JSON.stringify(mergedDb));
      localStorage.setItem('store_mapping_db', JSON.stringify(mergedDb));
      try {
        if (isBackendConnected) {
          await api.importState(mergedDb);
          await refreshFromBackend();
        }
      } catch (err) {
        console.warn('Could not sync imported planogram to backend:', err);
      }
    },
    [isBackendConnected, refreshFromBackend, db],
  );

  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeLocationCode, setActiveLocationCode] = useState(null);
  const [scannerOrigin, setScannerOrigin] = useState('locations');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  const openScanner = useCallback((origin = 'locations') => {
    setScannerOrigin(origin);
    setActiveTab('scanner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const applyScanToLocations = useCallback((code) => {
    if (code) {
      setGlobalSearchQuery(code);
    }
    setActiveTab('locations');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const viewLocationProducts = useCallback((locCode) => {
    setActiveLocationCode(locCode || null);
    setActiveTab('location-products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const viewLocations = useCallback(() => {
    setActiveTab('locations');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const value = useMemo(
    () => ({
      db,
      isBackendConnected,
      backendLastSync,
      act,
      // Entity actions
      assignProductToBlock,
      unassignProductFromBlock,
      saveProductEntity,
      deleteProductEntity,
      createMappingEntity,
      deleteMappingEntity,
      saveLocationCodeEntity,
      deleteLocationCodeEntity,
      fetchLocationCodeEntity,
      syncAllToBackend,
      // Planogram & batch actions
      reset,
      purgeAllOperationalData,
      loadSample,
      importPlanogram,
      refreshFromBackend,
      activeTab,
      setActiveTab,
      activeLocationCode,
      setActiveLocationCode,
      scannerOrigin,
      setScannerOrigin,
      globalSearchQuery,
      setGlobalSearchQuery,
      openScanner,
      applyScanToLocations,
      viewLocationProducts,
      viewLocations,
    }),
    [
      db,
      isBackendConnected,
      backendLastSync,
      act,
      assignProductToBlock,
      unassignProductFromBlock,
      saveProductEntity,
      deleteProductEntity,
      createMappingEntity,
      deleteMappingEntity,
      saveLocationCodeEntity,
      deleteLocationCodeEntity,
      fetchLocationCodeEntity,
      syncAllToBackend,
      reset,
      loadSample,
      importPlanogram,
      refreshFromBackend,
      activeTab,
      activeLocationCode,
      scannerOrigin,
      globalSearchQuery,
      openScanner,
      applyScanToLocations,
      viewLocationProducts,
      viewLocations,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore must be used within StoreProvider');
  return c;
}
