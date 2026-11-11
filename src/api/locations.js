import { request } from './client.js';
import { loadStockCollection, saveStockCollection } from './cache.js';
import { loadStockLocationCodes, syncLocationCodeToPlanogramDb, removeLocationFromPlanogram, commitDeletedLocations } from './locationCache.js';
import { locationArea } from '../utils/locationArea';
import { mainStoreCode } from '../utils/mainStoreCode';
import { toLocationArray } from '../utils/planogramData';
import { saveMappingCache } from '../utils/mappingCache';

export const adminLocationCodeAPI = {
  getAll: async (params = {}) => {
    try {
      const qs = params.area ? `?area=${encodeURIComponent(params.area)}` : '';
      const res = await request(`/locations${qs}`);
      if (res && Array.isArray(res.data)) {
        if (!params.area) {
          const local = loadStockCollection('location-codes');
          const localMap = new Map();
          local.forEach((l) => {
            if (l && (l.id || l.code)) {
              localMap.set(String(l.id), l);
              if (l.code) localMap.set(String(l.code).trim().toUpperCase(), l);
            }
          });
          const merged = res.data.map((remote) => {
            const cached = localMap.get(String(remote.id)) || (remote.code ? localMap.get(String(remote.code).trim().toUpperCase()) : null) || {};
            const curProductIds = Array.isArray(remote.productIds) && remote.productIds.length > 0
              ? remote.productIds
              : (Array.isArray(cached.productIds) && cached.productIds.length > 0
                  ? cached.productIds
                  : (remote.productId ? [remote.productId] : (cached.productId ? [cached.productId] : [])));
            const curAssignedSkus = Array.isArray(remote.assignedProducts) && remote.assignedProducts.length > 0
              ? remote.assignedProducts
              : (Array.isArray(cached.assignedProducts) && cached.assignedProducts.length > 0
                  ? cached.assignedProducts
                  : (Array.isArray(cached.assignedProductSkus) && cached.assignedProductSkus.length > 0
                      ? cached.assignedProductSkus
                      : (remote.assignedProductSku ? [remote.assignedProductSku] : (cached.assignedProductSku ? [cached.assignedProductSku] : []))));
            return {
              ...cached,
              ...remote,
              productIds: curProductIds,
              assignedProducts: curAssignedSkus,
              assignedProductSkus: curAssignedSkus,
            };
          });
          saveStockCollection('location-codes', merged);
        }
        return res;
      }
    } catch {}

    const local = loadStockLocationCodes();
    return { success: true, data: params.area ? local.filter(item => locationArea(item) === params.area.toUpperCase()) : local };
  },

  getById: async (id) => {
    try {
      const res = await request(`/locations/${id}`);
      if (res && res.data) return res;
    } catch {}

    const local = loadStockLocationCodes();
    const found = local.find((l) => String(l.id) === String(id) || String(l.code) === String(id));
    if (!found) throw new Error('Location code not found');
    return { success: true, data: found };
  },

  getByCode: async (code) => {
    try {
      const res = await request(`/locations/by-code/${encodeURIComponent(code)}`);
      if (res && res.data) return res;
    } catch {}

    const local = loadStockLocationCodes();
    const found = local.find((l) => String(l.code).toUpperCase() === String(code).toUpperCase());
    if (!found) throw new Error('Location code not found: ' + code);
    return { success: true, data: found };
  },

  create: async (data) => {
    const cleanCode = (data.code || data.fullCode || '').trim();
    const nextId = data.id || `loc-${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, '-') || Date.now()}`;
    const payload = {
      id: nextId,
      code: cleanCode,
      fullCode: cleanCode,
      store: data.store || 'BG01',
      storeName: data.storeName || "សាខាទី១ (B' Groceries Hyperstore)",
      zone: data.zone || 'GRC',
      zoneName: data.zoneName || data.zone || 'Grocery',
      zoneNameKm: data.zoneNameKm || data.zoneName || data.zone || 'គ្រឿងទេស និងអាហារស្ងួត',
      aisle: data.aisle || data.round || 'A01',
      round: data.aisle || data.round || 'A01',
      side: (data.side || 'L').trim().toUpperCase(),
      bay: data.bay || data.block || 'B01',
      block: data.bay || data.block || 'B01',
      shelf: data.shelf || data.cell || 'S01',
      cell: data.shelf || data.cell || 'S01',
      position: mainStoreCode(cleanCode, data) ? '' : (data.position || 'P01').trim().toUpperCase(),
      categoryDesc: data.categoryDesc || '',
      categoryEn: data.categoryEn || data.categoryDesc || '',
      categoryKm: data.categoryKm || '',
      barcode: data.barcode || cleanCode,
      remark: data.remark || '',
      area: data.area || 'STORE',
      locationType: data.area === 'WAREHOUSE' ? 'WAREHOUSE' : data.area === 'STOCK_ROOM' ? 'STOCK_ROOM' : 'MAIN_STORE',
      linkedWarehouse: toLocationArray(data.linkedWarehouseLocations ?? data.linkedWarehouse).join(', '),
      linkedWarehouseLocations: toLocationArray(data.linkedWarehouseLocations ?? data.linkedWarehouse),
      status: data.status || (data.active !== false ? 'ACTIVE' : 'INACTIVE'),
      active: data.active !== false,
      linkedStoreLocation: toLocationArray(data.linkedStoreLocations || data.linkedStoreLocation || data.linkedStore || data.mainStoreLocationCode || data.mainStoreLocation).join(', '),
      linkedStoreLocations: toLocationArray(data.linkedStoreLocations || data.linkedStoreLocation || data.linkedStore || data.mainStoreLocationCode || data.mainStoreLocation),
      mainStoreLocationCode: toLocationArray(data.mainStoreLocationCode || data.mainStoreLocation || data.linkedStoreLocations || data.linkedStoreLocation || data.linkedStore).join(', '),
      linkedStockRoom: toLocationArray(data.linkedStockRoom || data.stockRoomLocation || data.stockRoomLocationCode).join(', '),
      stockRoomLocation: toLocationArray(data.stockRoomLocation || data.linkedStockRoom || data.stockRoomLocationCode).join(', '),
      stockRoomLocationCode: toLocationArray(data.stockRoomLocationCode || data.stockRoomLocation || data.linkedStockRoom).join(', '),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const backendRes = await request('/locations', {
      method: 'POST', body: JSON.stringify(payload),
    });
    if (backendRes?.success === false || !backendRes?.data) throw new Error(backendRes?.message || 'Location creation failed');

    const storeLinks = toLocationArray(
      payload.linkedStoreLocations?.length
        ? payload.linkedStoreLocations
        : backendRes?.data?.linkedStoreLocations || backendRes?.data?.linkedStoreLocation || backendRes?.data?.mainStoreLocationCode || payload.linkedStoreLocation
    );
    const stockLinks = toLocationArray(
      payload.linkedStockRoom || payload.stockRoomLocation || payload.stockRoomLocationCode || backendRes?.data?.linkedStockRoom || backendRes?.data?.stockRoomLocation || backendRes?.data?.stockRoomLocationCode
    );

    const saved = {
      ...payload,
      ...(backendRes?.data || {}),
      linkedStoreLocation: storeLinks.join(', '),
      linkedStoreLocations: storeLinks,
      mainStoreLocationCode: storeLinks.join(', '),
      linkedStockRoom: stockLinks.join(', '),
      stockRoomLocation: stockLinks.join(', '),
      stockRoomLocationCode: stockLinks.join(', '),
    };
    const local = loadStockLocationCodes();
    const updated = [saved, ...local.filter((l) => l.id !== saved.id && l.code !== saved.code)];
    saveStockCollection('location-codes', updated);
    syncLocationCodeToPlanogramDb(saved);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updated }));
    }
    return { success: true, data: saved };
  },

  bulkCreate: async (itemsArray) => {
    if (!Array.isArray(itemsArray) || itemsArray.length === 0) {
      return { success: true, count: 0, data: [] };
    }

    const local = loadStockLocationCodes();
    const existingMap = new Map(local.map((l) => [(l.code || l.fullCode || '').toUpperCase(), l]));
    const savedList = [];

    for (const data of itemsArray) {
      const cleanCode = (data.code || data.fullCode || '').trim().toUpperCase();
      if (!cleanCode) continue;

      const existing = existingMap.get(cleanCode);
      const nextId = data.id || existing?.id || `loc-${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

      const storeLinks = toLocationArray(
        data.linkedStoreLocations?.length
          ? data.linkedStoreLocations
          : data.linkedStoreLocation !== undefined
          ? data.linkedStoreLocation
          : existing?.linkedStoreLocations || existing?.linkedStoreLocation
      );
      const stockLinks = toLocationArray(
        data.linkedStockRoom || data.stockRoomLocation || existing?.linkedStockRoom || existing?.stockRoomLocation
      );

      const payload = {
        ...(existing || {}),
        ...data,
        id: nextId,
        code: cleanCode,
        fullCode: cleanCode,
        store: data.store || existing?.store || 'BG01',
        storeName: data.storeName || existing?.storeName || "សាខាទី១ (B' Groceries Hyperstore)",
        zone: data.zone || existing?.zone || 'GRC',
        zoneName: data.zoneName || existing?.zoneName || data.zone || 'Grocery',
        zoneNameKm: data.zoneNameKm || existing?.zoneNameKm || data.zoneName || 'គ្រឿងទេស និងអាហារស្ងួត',
        aisle: data.aisle || data.round || existing?.aisle || 'A01',
        round: data.aisle || data.round || existing?.round || 'A01',
        side: (data.side || existing?.side || 'L').trim().toUpperCase(),
        bay: data.bay || data.block || existing?.bay || 'B01',
        block: data.bay || data.block || existing?.block || 'B01',
        shelf: data.shelf || data.cell || existing?.shelf || 'S01',
        cell: data.shelf || data.cell || existing?.cell || 'S01',
        position: (data.position || existing?.position || 'P01').trim().toUpperCase(),
        categoryDesc: data.categoryDesc !== undefined ? data.categoryDesc : (existing?.categoryDesc || ''),
        categoryEn: data.categoryEn !== undefined ? data.categoryEn : (existing?.categoryEn || data.categoryDesc || ''),
        categoryKm: data.categoryKm !== undefined ? data.categoryKm : (existing?.categoryKm || ''),
        barcode: data.barcode || existing?.barcode || cleanCode,
        remark: data.remark !== undefined ? data.remark : (existing?.remark || ''),
        area: data.area || existing?.area || 'STORE',
        status: data.status || (data.active !== false ? 'ACTIVE' : 'INACTIVE'),
        active: data.active !== false,
        linkedStoreLocation: storeLinks.join(', '),
        linkedStoreLocations: storeLinks,
        mainStoreLocationCode: storeLinks.join(', '),
        linkedStockRoom: stockLinks.join(', '),
        stockRoomLocation: stockLinks.join(', '),
        stockRoomLocationCode: stockLinks.join(', '),
        updatedAt: new Date().toISOString(),
      };
      if (!existing) {
        payload.createdAt = new Date().toISOString();
      }

      existingMap.set(cleanCode, payload);
      savedList.push(payload);
    }

    const updated = Array.from(existingMap.values());
    saveStockCollection('location-codes', updated);

    // Sync to planogram DB batch
    try {
      const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db');
      const db = raw ? JSON.parse(raw) : { locationCodes: [], blocks: [] };
      if (!Array.isArray(db.locationCodes)) db.locationCodes = [];

      for (const loc of savedList) {
        const idx = db.locationCodes.findIndex((l) => l.id === loc.id || l.code === loc.code);
        if (idx >= 0) {
          db.locationCodes[idx] = { ...db.locationCodes[idx], ...loc };
        } else {
          db.locationCodes.unshift(loc);
        }
      }
      saveMappingCache(db);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: db }));
      }
    } catch (e) {
      console.warn('Could not sync bulk locations to planogram db:', e);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updated }));
      window.dispatchEvent(new Event('storage'));
    }

    // Post to backend asynchronously in chunks
    (async () => {
      try {
        for (const item of savedList) {
          try {
            await request('/locations', {
              method: 'POST',
              body: JSON.stringify(item),
            });
          } catch {}
        }
      } catch {}
    })();

    return { success: true, count: savedList.length, data: savedList };
  },

  update: async (id, data) => {
    // Keep aliases consistent: the backend reads the canonical fields first.
    const payload = { ...data };
    const storeValue = data.linkedStoreLocations ?? data.linkedStoreLocation ?? data.mainStoreLocationCode;
    const roomValue = data.linkedStockRoom ?? data.stockRoomLocation ?? data.stockRoomLocationCode;
    const warehouseValue = data.linkedWarehouseLocations ?? data.linkedWarehouse;
    if (warehouseValue !== undefined) {
      const links = toLocationArray(warehouseValue);
      Object.assign(payload, { linkedWarehouseLocations: links, linkedWarehouse: links.join(', ') });
    }
    if (storeValue !== undefined) {
      const links = toLocationArray(storeValue);
      Object.assign(payload, { linkedStoreLocations: links, linkedStoreLocation: links.join(', '), mainStoreLocationCode: links.join(', '), mainStoreLocation: links.join(', '), storeLocationCode: links.join(', ') });
    }
    if (roomValue !== undefined) {
      const links = toLocationArray(roomValue).join(', ');
      Object.assign(payload, { linkedStockRoom: links, stockRoomLocation: links, stockRoomLocationCode: links, stockLocationCode: links });
    }
    const backendRes = await request('/locations/' + encodeURIComponent(id), {
      method: 'PUT', body: JSON.stringify(payload),
    });
    if (backendRes?.success === false || !backendRes?.data) throw new Error(backendRes?.message || 'Location save failed');
    const saved = {
      ...payload,
      ...backendRes.data,
      productIds: payload.productIds || backendRes.data.productIds || (payload.productId ? [payload.productId] : []),
      assignedProducts: payload.assignedProducts || backendRes.data.assignedProducts || (payload.assignedProductSku ? [payload.assignedProductSku] : []),
      assignedProductSkus: payload.assignedProductSkus || payload.assignedProducts || backendRes.data.assignedProductSkus || [],
    };
    const previous = loadStockLocationCodes().find(item => String(item.id) === String(id));
    if (previous && locationArea(previous) === 'WAREHOUSE' && previous.code !== saved.code) removeLocationFromPlanogram(id);
    const local = loadStockLocationCodes();
    const updated = local.filter(item => String(item.id) !== String(id) && item.code !== saved.code);
    updated.push(saved);
    saveStockCollection('location-codes', updated);
    syncLocationCodeToPlanogramDb(saved);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updated }));
    return { success: true, data: saved };
  },

  delete: async (id, { deferLocal = false } = {}) => {
    let message = 'Location deleted.';
    try {
      const response = await request(`/locations/${id}`, { method: 'DELETE' });
      if (response?.success === false) throw new Error(response.message || 'Location deletion failed');
      message = response.message || message;
    } catch (error) {
      if (/violates.*foreign key|stock_on_hand_location_id_fkey|location_code_registry.*RESTRICT/is.test(error.message || '')) {
        throw new Error('This location still has stock records or transaction history. Move or adjust its stock first. If it has history, mark it inactive instead of deleting it.');
      }
      // A previous server delete may have succeeded before a local cache write
      // failed. Only reconcile a retry after the server confirms the ID is gone.
      if (!/location not found/i.test(error.message || '')) throw error;
      const snapshot = await request('/locations');
      if (snapshot?.success === false || !Array.isArray(snapshot?.data) || snapshot.data.some(item => [item.id, item.code, item.fullCode].some(value => value != null && String(value) === String(id)))) throw error;
    }
    if (!deferLocal) commitDeletedLocations([id]);
    return { success: true, data: null, message };
  },

  deleteMany: async (ids, onProgress = () => {}) => {
    const targets = [...new Set(ids.map(String))];
    const completed = [];
    let error = '';
    const notices = [];
    try {
      for (const id of targets) {
        const response = await adminLocationCodeAPI.delete(id, { deferLocal: true });
        if (response.message?.includes('automatically transferred')) notices.push(response.message);
        completed.push(id);
        onProgress(completed.length, targets.length);
      }
    } catch (err) { error = err.message || 'Could not delete location.'; }
    // Reconcile once, including successes before a failure. Never retry IDs
    // whose server deletions have already succeeded.
    if (completed.length) {
      try { commitDeletedLocations(completed); }
      catch (err) { error = [error, 'Server deletion succeeded, but the local cache could not update: ' + err.message].filter(Boolean).join(' '); }
    }
    return { completed, error, notice: notices.join('\n') };
  },

  resetByArea: async (area = 'ALL') => {
    const targetArea = (area || 'ALL').toUpperCase();
    if (!['STORE', 'STOCK_ROOM', 'ALL'].includes(targetArea)) throw new Error('Unsupported reset area');
    const local = loadStockLocationCodes();
    let updated = [];

    const isStockLoc = (l) => {
      if (!l) return false;
      const a = (l.area || '').toUpperCase();
      if (a === 'WAREHOUSE') return false;
      if (a === 'STOCK_ROOM') return true;
      if (a === 'STORE') return false;
      const code = String(l.code || l.fullCode || '').toUpperCase();
      return code.startsWith('SR-') || code === 'SR-WAREHOUSE' || /^R\d+[-_]/i.test(code) || /^R\d+$/i.test(code);
    };
    const isStoreLoc = (l) => locationArea(l) === 'STORE';

    if (targetArea === 'STORE') {
      // Keep only Stock Room
      updated = local.filter(l => !isStoreLoc(l));
    } else if (targetArea === 'STOCK_ROOM') {
      // Keep only Store
      updated = local.filter(l => !isStockLoc(l));
    } else {
      updated = [];
    }

    saveStockCollection('location-codes', updated);

    // Also sync to planogram db
    try {
      const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db');
      if (raw) {
        const db = JSON.parse(raw);
        if (targetArea === 'STORE') {
          const targetZoneIds = new Set((db.zones || []).filter(isStoreLoc).map((z) => z.id));
          const targetTableIds = new Set((db.tables || []).filter((t) => targetZoneIds.has(t.zoneId)).map((t) => t.id));
          const targetFloorIds = new Set((db.floors || []).filter((f) => targetTableIds.has(f.tableId)).map((f) => f.id));
          const targetBlockIds = new Set((db.blocks || []).filter((b) => targetFloorIds.has(b.floorId) || (!(db.floors || []).some(f => f.id === b.floorId) && isStoreLoc(b))).map((b) => b.id));

          db.zones = (db.zones || []).filter((z) => !targetZoneIds.has(z.id));
          db.tables = (db.tables || []).filter((t) => !targetTableIds.has(t.id));
          db.floors = (db.floors || []).filter((f) => !targetFloorIds.has(f.id));
          db.blocks = (db.blocks || []).filter((b) => !targetBlockIds.has(b.id));
          db.mappings = (db.mappings || []).filter((m) => !targetBlockIds.has(m.blockId) && !targetBlockIds.has(m.storeBlockId));
          db.locationCodes = (db.locationCodes || []).filter(l => !isStoreLoc(l));
        } else if (targetArea === 'STOCK_ROOM') {
          const targetZoneIds = new Set((db.zones || []).filter(isStockLoc).map((z) => z.id));
          const targetTableIds = new Set((db.tables || []).filter((t) => targetZoneIds.has(t.zoneId)).map((t) => t.id));
          const targetFloorIds = new Set((db.floors || []).filter((f) => targetTableIds.has(f.tableId)).map((f) => f.id));
          const targetBlockIds = new Set((db.blocks || []).filter((b) => targetFloorIds.has(b.floorId) || (!(db.floors || []).some(f => f.id === b.floorId) && isStockLoc(b))).map((b) => b.id));

          db.zones = (db.zones || []).filter((z) => !targetZoneIds.has(z.id));
          db.tables = (db.tables || []).filter((t) => !targetTableIds.has(t.id));
          db.floors = (db.floors || []).filter((f) => !targetFloorIds.has(f.id));
          db.blocks = (db.blocks || []).filter((b) => !targetBlockIds.has(b.id));
          db.mappings = (db.mappings || []).filter((m) => !targetBlockIds.has(m.blockId) && !targetBlockIds.has(m.stockBlockId));
          db.locationCodes = (db.locationCodes || []).filter(l => !isStockLoc(l));
        } else {
          db.zones = [];
          db.tables = [];
          db.floors = [];
          db.blocks = [];
          db.mappings = [];
          db.locationCodes = [];
        }
        saveMappingCache(db);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: db }));
        }
      }
    } catch (e) {
      console.warn('Error updating planogram db during location reset:', e);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updated }));
      window.dispatchEvent(new Event('storage'));
    }

    try {
      await request(`/mapping/reset?area=${encodeURIComponent(targetArea)}`, { method: 'POST' });
    } catch {}

    return { success: true, count: updated.length, data: updated };
  },

  syncFromPlanogram: (customDb) => {
    try {
      let locs = [];
      if (customDb && Array.isArray(customDb.locationCodes)) {
        locs = customDb.locationCodes;
      } else {
        const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.locationCodes) && parsed.locationCodes.length > 0) {
            locs = parsed.locationCodes;
          }
        }
      }
      if (locs.length > 0) {
        const isStockRoomLoc = (l) => {
          if (!l) return false;
          const a = (l.area || '').toUpperCase();
          if (a === 'STOCK_ROOM' || a === 'WAREHOUSE') return true;
          if (a === 'STORE') return false;
          const code = String(l.code || l.fullCode || '').toUpperCase();
          return code.startsWith('SR-') || code === 'SR-WAREHOUSE' || /^R\d+[-_]/i.test(code) || /^R\d+$/i.test(code);
        };

        const existing = loadStockLocationCodes() || [];
        const hasStockInNewLocs = locs.some(isStockRoomLoc);
        const hasStoreInNewLocs = locs.some((l) => !isStockRoomLoc(l));

        let finalLocs = locs;

        // If newly synced locations only contain STORE locations, preserve existing STOCK_ROOM locations!
        if (hasStoreInNewLocs && !hasStockInNewLocs) {
          const existingStockRoom = existing.filter(isStockRoomLoc);
          finalLocs = [...locs, ...existingStockRoom];
        }
        // If newly synced locations only contain STOCK_ROOM locations, preserve existing STORE locations!
        else if (hasStockInNewLocs && !hasStoreInNewLocs) {
          const existingStore = existing.filter((l) => !isStockRoomLoc(l));
          finalLocs = [...existingStore, ...locs];
        }

        const presentAreas = new Set(locs.map(locationArea));
        finalLocs = [...locs, ...existing.filter(item => !presentAreas.has(locationArea(item)))];
        saveStockCollection('location-codes', finalLocs);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: finalLocs }));
        }
        return finalLocs;
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  },
};

export const locationCodeAPI = adminLocationCodeAPI;

export const adminLocationAPI = adminLocationCodeAPI;
