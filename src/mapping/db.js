import { buildPlanogramDB } from '../utils/planogramData';

export const emptyDB = () => ({
  zones: [],
  tables: [],
  floors: [],
  blocks: [],
  products: [],
  mappings: [],
  locationCodes: [],
});

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const fail = (db, error) => ({ db, error });
const ok = (db) => ({ db });

export const MAX_PER_LEVEL = 50;

const nextNumber = (nums) => (nums.length ? Math.max(...nums) + 1 : 1);

/* ---------- Location codes ---------- */

const prefix = (area) => (area === 'WAREHOUSE' ? 'WH-' : area === 'STOCK_ROOM' ? 'SR-' : '');

export const zoneCode = (z) => (z.code ? z.code : `${prefix(z.area)}Z${z.number}`);

export const tableCode = (db, t) => {
  if (t.code) return t.code;
  const z = db.zones.find((x) => x.id === t.zoneId);
  return z ? `${zoneCode(z)}-T${t.number}` : `T${t.number}`;
};

export const floorCode = (db, f) => {
  if (f.code) return f.code;
  const t = db.tables.find((x) => x.id === f.tableId);
  return t ? `${tableCode(db, t)}-F${f.number}` : `F${f.number}`;
};

export const blockCode = (db, b) => {
  if (!b) return '';
  if (b.code) return b.code;
  if (b.locationCode) return b.locationCode;
  const f = db?.floors?.find((x) => x && x.id === b.floorId);
  return f ? `${floorCode(db, f)}-B${b.number || 1}` : `B${b.number || 1}`;
};

export const blockArea = (db, b) => {
  if (!b) return null;
  const f = db?.floors?.find((x) => x && x.id === b.floorId);
  const t = f && db?.tables?.find((x) => x && x.id === f.tableId);
  const z = t && db?.zones?.find((x) => x && x.id === t.zoneId);
  return z ? z.area : (b.area || null);
};

/** All blocks of an area sorted by location code order (zone, table, floor, block). */
export const blocksOfArea = (db, area) => {
  if (!db || !Array.isArray(db.blocks)) return [];
  const floors = Array.isArray(db.floors) ? db.floors : [];
  const tables = Array.isArray(db.tables) ? db.tables : [];
  const zones = Array.isArray(db.zones) ? db.zones : [];
  const out = [];

  for (const b of db.blocks) {
    if (!b) continue;
    const f = floors.find((x) => x && x.id === b.floorId);
    const t = f && tables.find((x) => x && x.id === f.tableId);
    const z = t && zones.find((x) => x && x.id === t.zoneId);
    if (f && t && z && z.area === area) {
      out.push({
        b,
        key: [
          Number(z.number) || 0,
          Number(t.number) || 0,
          Number(f.number) || 0,
          Number(b.number) || 0,
        ],
      });
    }
  }

  out.sort((a, c) => {
    for (let i = 0; i < 4; i++) {
      const diff = a.key[i] - c.key[i];
      if (diff !== 0) return diff;
    }
    return 0;
  });

  return out.map((x) => x.b);
};

/* ---------- Cascade helpers ---------- */

const purge = (db, s) => {
  const dead = (id) => s.blocks.has(id);
  const deletedCodes = new Set(db.blocks.filter(x => dead(x.id)).map(x => blockCode(db, x).toUpperCase()));
  const remainingBlocks = db.blocks.filter((x) => !s.blocks.has(x.id));
  const remainingBlockIds = new Set(remainingBlocks.map((b) => b.id));
  return {
    ...db,
    zones: db.zones.filter((x) => !s.zones.has(x.id)),
    tables: db.tables.filter((x) => !s.tables.has(x.id)),
    floors: db.floors.filter((x) => !s.floors.has(x.id)),
    blocks: remainingBlocks,
    mappings: db.mappings.filter((m) => !dead(m.storeBlockId) && !dead(m.stockBlockId)),
    locationCodes: (db.locationCodes || []).filter((l) =>
      (!l.blockId || remainingBlockIds.has(l.blockId)) && !deletedCodes.has(String(l.code || l.fullCode || '').toUpperCase())),
  };
};

const collect = (
  db,
  zoneIds,
  tableIds,
  floorIds,
  blockIds,
) => {
  const zones = new Set(zoneIds);
  const tables = new Set(tableIds);
  for (const t of db.tables) if (zones.has(t.zoneId)) tables.add(t.id);
  const floors = new Set(floorIds);
  for (const f of db.floors) if (tables.has(f.tableId)) floors.add(f.id);
  const blocks = new Set(blockIds);
  for (const b of db.blocks) if (floors.has(b.floorId)) blocks.add(b.id);
  return { zones, tables, floors, blocks };
};

/* ---------- Location operations ---------- */

export const addZone = (db, area) => {
  const n = nextNumber(db.zones.filter((z) => z.area === area).map((z) => z.number));
  if (n > MAX_PER_LEVEL) return fail(db, 'err.limit');
  const zone = { id: uid(), area, number: n, nameEn: `Zone ${n}`, nameKm: `តំបន់ ${n}` };
  return ok({ ...db, zones: [...db.zones, zone] });
};

export const addTable = (db, zoneId) => {
  if (!db.zones.some((z) => z.id === zoneId)) return fail(db, 'err.notFound');
  const n = nextNumber(db.tables.filter((t) => t.zoneId === zoneId).map((t) => t.number));
  if (n > MAX_PER_LEVEL) return fail(db, 'err.limit');
  const rec = { id: uid(), zoneId, number: n, nameEn: `Table ${n}`, nameKm: `តុ ${n}` };
  return ok({ ...db, tables: [...db.tables, rec] });
};

export const addFloor = (db, tableId) => {
  if (!db.tables.some((t) => t.id === tableId)) return fail(db, 'err.notFound');
  const n = nextNumber(db.floors.filter((f) => f.tableId === tableId).map((f) => f.number));
  if (n > MAX_PER_LEVEL) return fail(db, 'err.limit');
  return ok({ ...db, floors: [...db.floors, { id: uid(), tableId, number: n }] });
};

export const addBlock = (db, floorId) => {
  if (!db.floors.some((f) => f.id === floorId)) return fail(db, 'err.notFound');
  const n = nextNumber(db.blocks.filter((b) => b.floorId === floorId).map((b) => b.number));
  if (n > MAX_PER_LEVEL) return fail(db, 'err.limit');
  return ok({ ...db, blocks: [...db.blocks, { id: uid(), floorId, number: n, productId: null }] });
};

export const renameZone = (db, id, nameEn, nameKm) => {
  if (!nameEn.trim() || !nameKm.trim()) return fail(db, 'err.nameRequired');
  if (!db.zones.some((z) => z.id === id)) return fail(db, 'err.notFound');
  return ok({
    ...db,
    zones: db.zones.map((z) => (z.id === id ? { ...z, nameEn: nameEn.trim(), nameKm: nameKm.trim() } : z)),
  });
};

export const renameTable = (db, id, nameEn, nameKm) => {
  if (!nameEn.trim() || !nameKm.trim()) return fail(db, 'err.nameRequired');
  if (!db.tables.some((t) => t.id === id)) return fail(db, 'err.notFound');
  return ok({
    ...db,
    tables: db.tables.map((t) => (t.id === id ? { ...t, nameEn: nameEn.trim(), nameKm: nameKm.trim() } : t)),
  });
};

export const deleteZone = (db, id) =>
  ok(purge(db, collect(db, [id], [], [], [])));
export const deleteTable = (db, id) =>
  ok(purge(db, collect(db, [], [id], [], [])));
export const deleteFloor = (db, id) =>
  ok(purge(db, collect(db, [], [], [id], [])));
export const deleteBlock = (db, id) =>
  ok(purge(db, collect(db, [], [], [], [id])));

export const setBlockProduct = (db, blockId, productId) => {
  const b = db.blocks.find((x) => x.id === blockId);
  if (!b) return fail(db, 'err.notFound');
  if (productId !== null && !db.products.some((p) => p.id === productId)) return fail(db, 'err.notFound');
  if (b.productId === productId && (!b.productIds || (b.productIds.length === 1 && b.productIds[0] === productId))) return ok(db);
  if (db.mappings.some((m) => m.storeBlockId === blockId || m.stockBlockId === blockId))
    return fail(db, 'err.blockMapped');

  const curIds = Array.isArray(b.productIds) ? b.productIds : (b.productId ? [b.productId] : []);
  const newIds = productId ? (curIds.includes(productId) ? curIds : [...curIds, productId]) : [];
  const prod = productId ? db.products.find((p) => p.id === productId) : null;
  const curSkus = Array.isArray(b.assignedProductSkus) ? b.assignedProductSkus : (b.assignedProductSku ? [b.assignedProductSku] : []);
  const newSkus = prod?.sku ? (curSkus.includes(prod.sku) ? curSkus : [...curSkus, prod.sku]) : [];

  return ok({
    ...db,
    blocks: db.blocks.map((x) =>
      x.id === blockId
        ? {
            ...x,
            productId: newIds[0] || productId || null,
            assignedProductSku: newSkus[0] || (prod?.sku || null),
            productIds: newIds,
            assignedProductSkus: newSkus,
            assignedProducts: newSkus,
          }
        : x
    ),
  });
};

/** Idempotent: creates only the zones/tables/floors/blocks that are missing, never deletes. */
export const generateStructure = (
  db,
  area,
  zones,
  tables,
  floors,
  blocks,
) => {
  for (const n of [zones, tables, floors, blocks])
    if (!Number.isInteger(n) || n < 1 || n > MAX_PER_LEVEL) return fail(db, 'err.limit');

  const next = {
    ...db,
    zones: [...db.zones],
    tables: [...db.tables],
    floors: [...db.floors],
    blocks: [...db.blocks],
  };
  for (let zn = 1; zn <= zones; zn++) {
    let z = next.zones.find((x) => x.area === area && x.number === zn);
    if (!z) {
      z = { id: uid(), area, number: zn, nameEn: `Zone ${zn}`, nameKm: `តំបន់ ${zn}` };
      next.zones.push(z);
    }
    for (let tn = 1; tn <= tables; tn++) {
      const zid = z.id;
      let t = next.tables.find((x) => x.zoneId === zid && x.number === tn);
      if (!t) {
        t = { id: uid(), zoneId: zid, number: tn, nameEn: `Table ${tn}`, nameKm: `តុ ${tn}` };
        next.tables.push(t);
      }
      for (let fn = 1; fn <= floors; fn++) {
        const tid = t.id;
        let f = next.floors.find((x) => x.tableId === tid && x.number === fn);
        if (!f) {
          f = { id: uid(), tableId: tid, number: fn };
          next.floors.push(f);
        }
        for (let bn = 1; bn <= blocks; bn++) {
          const fid = f.id;
          if (!next.blocks.some((x) => x.floorId === fid && x.number === bn))
            next.blocks.push({ id: uid(), floorId: fid, number: bn, productId: null });
        }
      }
    }
  }
  return ok(next);
};

/* ---------- Products ---------- */

export const saveProduct = (
  db,
  id,
  sku,
  nameEn,
  nameKm,
) => {
  const s = sku.trim().toUpperCase();
  if (!s) return fail(db, 'err.skuRequired');
  if (!nameEn.trim() || !nameKm.trim()) return fail(db, 'err.nameRequired');
  if (db.products.some((p) => p.sku === s && p.id !== id)) return fail(db, 'err.skuExists');
  if (id === null) {
    const p = { id: uid(), sku: s, nameEn: nameEn.trim(), nameKm: nameKm.trim() };
    return ok({ ...db, products: [...db.products, p] });
  }
  if (!db.products.some((p) => p.id === id)) return fail(db, 'err.notFound');
  return ok({
    ...db,
    products: db.products.map((p) =>
      p.id === id ? { ...p, sku: s, nameEn: nameEn.trim(), nameKm: nameKm.trim() } : p,
    ),
  });
};

export const deleteProduct = (db, id) => {
  if (db.blocks.some((b) => b.productId === id) || db.mappings.some((m) => m.productId === id))
    return fail(db, 'err.productInUse');
  return ok({ ...db, products: db.products.filter((p) => p.id !== id) });
};

/* ---------- Mappings (MS-xx) ---------- */

const nextMappingCode = (db) => {
  const nums = db.mappings.map((m) => parseInt(m.code.replace(/\D/g, ''), 10)).filter((n) => !isNaN(n));
  const n = nextNumber(nums);
  return `MS-${String(n).padStart(2, '0')}`;
};

export const createMapping = (db, storeBlockId, stockBlockId) => {
  if (!storeBlockId || !stockBlockId) return fail(db, 'err.selectBoth');
  const sb = db.blocks.find((b) => b.id === storeBlockId);
  const rb = db.blocks.find((b) => b.id === stockBlockId);
  if (!sb || !rb) return fail(db, 'err.notFound');
  if (blockArea(db, sb) !== 'STORE' || blockArea(db, rb) !== 'STOCK_ROOM') return fail(db, 'err.wrongArea');
  if (!sb.productId) return fail(db, 'err.needProduct');
  if (db.mappings.some((m) => m.storeBlockId === sb.id || m.stockBlockId === rb.id))
    return fail(db, 'err.alreadyMapped');
  if (rb.productId && rb.productId !== sb.productId) return fail(db, 'err.productMismatch');
  const mapping = {
    id: uid(),
    code: nextMappingCode(db),
    storeBlockId: sb.id,
    stockBlockId: rb.id,
    productId: sb.productId,
  };
  return ok({
    ...db,
    blocks: db.blocks.map((b) => (b.id === rb.id ? { ...b, productId: sb.productId } : b)),
    mappings: [...db.mappings, mapping],
  });
};

export const deleteMapping = (db, id) =>
  ok({ ...db, mappings: db.mappings.filter((m) => m.id !== id) });

export const clearAllMappings = (db) =>
  ok({ ...db, mappings: [] });

/* ---------- Sample data ---------- */

export const seedDB = () => {
  return buildPlanogramDB(undefined, { includeStockRoom: true });
};
