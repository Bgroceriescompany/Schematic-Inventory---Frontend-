import { mainStoreCode } from './mainStoreCode';
import { readImportWorkbook } from './excelImport';
import { resolveLocationConnections } from './locationConnections';
import { locationArea } from './locationArea';
import planogramRaw from '../data/planogramRaw.json';
import * as XLSX from 'xlsx';

export const REAL_PLANOGRAM_ITEMS = planogramRaw;

export const RAW_CODE_MAP = new Map(
  REAL_PLANOGRAM_ITEMS.map((r) => [r.code, r])
);

export const CATEGORY_METADATA = {
  GRC: { code: 'GRC', icon: '🛒', nameEn: 'Grocery', nameKm: 'គ្រឿងទេស និងអាហារស្ងួត', color: '#16a34a', bg: 'rgba(22, 163, 74, 0.12)' },
  PERA: { code: 'PERA', icon: '🍎', nameEn: 'Perishable', nameKm: 'ទំនិញស្រស់ (បន្លែ ផ្លែឈើ សាច់)', color: '#dc2626', bg: 'rgba(220, 38, 38, 0.12)' },
  'D& D': { code: 'D& D', alias: 'DD', icon: '🥛', nameEn: 'Daily & Dairy', nameKm: 'ទឹកដោះគោ និងអាហារត្រជាក់', color: '#0284c7', bg: 'rgba(2, 132, 199, 0.12)' },
  NF: { code: 'NF', icon: '🧴', nameEn: 'Non-Food', nameKm: 'ទំនិញមិនមែនអាហារ', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.12)' },
  HBC: { code: 'HBC', icon: '💄', nameEn: 'Health & Beauty Care', nameKm: 'សុខភាព និងសម្ផស្ស', color: '#db2777', bg: 'rgba(219, 39, 119, 0.12)' },
  HH: { code: 'HH', icon: '🧹', nameEn: 'Household', nameKm: 'សម្ភារៈផ្ទះបាយ និងប្រើប្រាស់', color: '#ea580c', bg: 'rgba(234, 88, 12, 0.12)' },
  PRO: { code: 'PRO', icon: '⭐', nameEn: 'Special Promotion', nameKm: 'ប្រូម៉ូសិនពិសេស', color: '#eab308', bg: 'rgba(234, 179, 8, 0.15)' },
  BABI: { code: 'BABI', icon: '👶', nameEn: 'Baby Care', nameKm: 'ផលិតផលទារក', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.12)' },
  TOY: { code: 'TOY', icon: '🧸', nameEn: 'Toys', nameKm: 'ប្រដាប់ក្មេងលេង', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' },
  STA: { code: 'STA', icon: '✏️', nameEn: 'Stationery', nameKm: 'សម្ភារៈការិយាល័យ និងសិក្សា', color: '#84cc16', bg: 'rgba(132, 204, 22, 0.12)' },
  DYI: { code: 'DYI', icon: '🔨', nameEn: 'DIY & Hardware', nameKm: 'សម្ភារៈជួសជុល និងសួនច្បារ', color: '#64748b', bg: 'rgba(100, 116, 139, 0.12)' },
  SSI: { code: 'SSI', icon: '🎉', nameEn: 'Seasonal Items', nameKm: 'ទំនិញតាមរដូវកាល', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)' },
  STOCK: { code: 'STOCK', icon: '📦', nameEn: 'Stock Room Reserve', nameKm: 'ឃ្លាំងស្តុកបម្រុង', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.12)' },
  SR: { code: 'SR', icon: '📦', nameEn: 'Stock Room Reserve', nameKm: 'ឃ្លាំងស្តុកបម្រុង', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.12)' },
};

export const SPECIAL_CATEGORY_MAP = {
  'Specail Promotion': { en: 'Special Promotion', km: 'ប្រូម៉ូសិនពិសេស' },
  'Seasionale item': { en: 'Seasonal Items', km: 'ទំនិញតាមរដូវកាល' },
  "Lady's Care": { en: "Lady's Care", km: 'ផលិតផលថែរក្សាស្ត្រី' },
  "Men's Care": { en: "Men's Care", km: 'ផលិតផលថែរក្សាបុរស' },
  'Sefty Vegetable': { en: 'Safety Vegetables', km: 'បន្លែសុវត្ថិភាព' },
  'Grill potato': { en: 'Grilled Potato', km: 'ដំឡូងដុត' },
  '12.STATIONERY/សម្ភារៈការិយាល័យ និង សិក្សា': { en: 'Stationery', km: 'សម្ភារៈការិយាល័យ និង សិក្សា' },
  'CONFECTIONARY/នំផ្អែម និង ស្ករគ្រាប់': { en: 'Confectionary', km: 'នំផ្អែម និង ស្ករគ្រាប់' },
  'GARDEN TOOL​សម្ភារះសួនច្បារ': { en: 'Garden Tools', km: 'សម្ភារៈសួនច្បារ' },
};

/**
 * Standardizes raw category string into clean English and Khmer components.
 */
export function cleanCategory(raw) {
  if (!raw) return { en: '', km: '' };
  const str = String(raw).trim();
  if (SPECIAL_CATEGORY_MAP[str]) return SPECIAL_CATEGORY_MAP[str];

  if (str.startsWith('PROCESSD FOOD/អាហារកែច្នៃ')) {
    const sub = str.replace('PROCESSD FOOD/អាហារកែច្នៃ', '').trim();
    const kmM = sub.match(/[\u1780-\u17FF\s]+/g);
    const enM = sub.replace(/[\u1780-\u17FF]+/g, '').replace(/[/\\-]+/g, ' ').trim();
    return {
      en: 'Processed Food - ' + (enM || 'General'),
      km: 'អាហារកែច្នៃ - ' + (kmM ? kmM.join(' ').trim() : enM || 'ទូទៅ'),
    };
  }

  const kmMatches = str.match(/[\u1780-\u17FF][\u1780-\u17FF\s0-9/().,-]*/g);
  let km = kmMatches ? kmMatches.join(' ').replace(/\s+/g, ' ').trim() : '';
  let en = str
    .replace(/[\u1780-\u17FF]+/g, '')
    .replace(/^[\d.]+\s*/, '')
    .replace(/[/\\-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  en = en.replace(/[/\\-]+$/, '').trim();

  return {
    en: en || str,
    km: km || en || str,
  };
}

export function getCategoryInfo(code) {
  if (!code) return { code: 'UNKNOWN', icon: '📦', nameEn: 'Other', nameKm: 'ផ្សេងៗ', color: '#64748b', bg: 'rgba(100, 116, 139, 0.1)' };
  const upper = String(code).trim().toUpperCase();
  if (CATEGORY_METADATA[upper]) return CATEGORY_METADATA[upper];
  if (upper === 'DD' || upper === 'D&D') return CATEGORY_METADATA['D& D'];
  if (upper.startsWith('SR-')) {
    const sub = upper.replace('SR-', '');
    const base = CATEGORY_METADATA[sub] || {};
    return {
      code: upper,
      icon: '🏭',
      nameEn: `${base.nameEn || sub} Reserve`,
      nameKm: `ឃ្លាំងបម្រុង ${base.nameKm || sub}`,
      color: '#1e3a8a',
      bg: 'rgba(30, 58, 138, 0.12)',
    };
  }
  return { code: upper, icon: '🏷️', nameEn: upper, nameKm: upper, color: '#475569', bg: 'rgba(71, 85, 105, 0.1)' };
}

/**
 * Extracts faceted values (departments, merchandise categories, rounds, sides, blocks, cells, positions) from a block list.
 */
export function extractPlanogramFacets(blocks = []) {
  const catCount = new Map();
  const merchCount = new Map();
  const roundCount = new Map();
  const sideCount = new Map();
  const blockCount = new Map();
  const cellCount = new Map();
  const posCount = new Map();

  for (const b of blocks) {
    const parsed = parseLocationCode(b.code || '', b);
    if (!parsed || !parsed.isValid) continue;

    const cat = parsed.category.toUpperCase();
    catCount.set(cat, (catCount.get(cat) || 0) + 1);

    // Merchandise Category (bilingual product category)
    const mEn = parsed.categoryEn || parsed.categoryDesc || cat;
    const mKm = parsed.categoryKm || parsed.categoryDesc || cat;
    const mKey = mEn;
    if (!merchCount.has(mKey)) {
      merchCount.set(mKey, {
        code: mKey,
        nameEn: mEn,
        nameKm: mKm,
        dept: cat,
        count: 0,
      });
    }
    merchCount.get(mKey).count++;

    const rnd = parsed.round.toUpperCase();
    roundCount.set(rnd, (roundCount.get(rnd) || 0) + 1);

    const sd = parsed.side.toUpperCase();
    sideCount.set(sd, (sideCount.get(sd) || 0) + 1);

    const blk = parsed.block.toUpperCase();
    blockCount.set(blk, (blockCount.get(blk) || 0) + 1);

    const cll = parsed.cell.toUpperCase();
    cellCount.set(cll, (cellCount.get(cll) || 0) + 1);

    const pos = parsed.position.toUpperCase();
    posCount.set(pos, (posCount.get(pos) || 0) + 1);
  }

  const sortedCategories = Array.from(catCount.entries())
    .map(([code, count]) => ({
      code,
      count,
      info: getCategoryInfo(code),
    }))
    .sort((a, b) => b.count - a.count);

  const sortedMerchCategories = Array.from(merchCount.values())
    .sort((a, b) => b.count - a.count || a.nameEn.localeCompare(b.nameEn));

  const naturalSort = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

  return {
    categories: sortedCategories,
    merchCategories: sortedMerchCategories,
    rounds: Array.from(roundCount.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => naturalSort(a.code, b.code)),
    sides: Array.from(sideCount.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => naturalSort(a.code, b.code)),
    blocks: Array.from(blockCount.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => naturalSort(a.code, b.code)),
    cells: Array.from(cellCount.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => naturalSort(a.code, b.code)),
    positions: Array.from(posCount.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => naturalSort(a.code, b.code)),
  };
}

/**
 * Parses a standard 7-part B'Groceries location code:
 * Format: BG01-PRO-AW1-L-B01-S01-P01
 *
 * 1. BG01: Store code (B'Groceries Store / សាខាទី១)
 * 2. PRO:  Category / Zone (Special Promotion, Grocery, etc.)
 * 3. AW1:  Round in store (Aisle / Walkway / Round)
 * 4. L:    Side (Left or Right)
 * 5. B01:  Gondola / Table Bay (Gondola end bay / Table bay)
 * 6. S01:  Cell (Shelf tier / floor level)
 * 7. P01:  Position (Item count from left to right)
 */
export function parseLocationCode(code, record = {}) {
  if (!code || typeof code !== 'string') return null;
  const trimmed = code.trim();
  const main = mainStoreCode(trimmed, record);
  if (main) {
    const category = record.zone || 'STORE';
    const categoryEn = record.categoryEn || record.categoryDesc || '';
    const categoryKm = record.categoryKm || '';
    return {
      isValid: true, isStock: false, isMainStoreWorkbook: true, raw: trimmed,
      store: record.store || 'BG01', category, categoryInfo: getCategoryInfo(category),
      round: main.fixture, side: main.face, sideNameEn: main.face, sideNameKm: main.face,
      block: main.bayCode, cell: main.level, position: '',
      shelfEnd: main.bayCode, cellInShelfEnd: main.level, positionFromLeft: '',
      categoryEn, categoryKm, categoryDesc: record.categoryDesc || [categoryEn, categoryKm].filter(Boolean).join(' / '),
      zoneNameEn: record.zoneName || '', zoneNameKm: record.zoneNameKm || '',
      barcode: record.barcode || trimmed,
      summaryEn: `Fixture ${main.fixture} • Face ${main.face} • Bay ${main.bay} • Level ${main.level}`,
      summaryKm: `លេខទូ ${main.fixture} • ខាង ${main.face} • ផ្នែក ${main.bay} • កម្រិត ${main.level}`,
    };
  }
  const rawItem = RAW_CODE_MAP.get(trimmed);
  const parts = trimmed.split('-');
  if (parts.length >= 7) {
    const store = parts[0];
    const category = parts[1];
    const round = parts[2];
    const sideCode = parts[3];
    const block = parts[4];
    const cell = parts[5];
    const position = parts[6];

    const isLeft = sideCode.toUpperCase() === 'L';
    const isRight = sideCode.toUpperCase() === 'R';
    const sideNameEn = isLeft ? 'Left' : isRight ? 'Right' : sideCode;
    const sideNameKm = isLeft ? 'ឆ្វេង' : isRight ? 'ស្តាំ' : sideCode;
    const catInfo = getCategoryInfo(category);

    const categoryEn = rawItem?.categoryEn || catInfo.nameEn || category;
    const categoryKm = rawItem?.categoryKm || catInfo.nameKm || category;
    const categoryDesc = rawItem?.categoryDesc || `${categoryEn} ${categoryKm}`.trim();
    const zoneNameEn = rawItem?.zoneName || catInfo.nameEn || category;
    const zoneNameKm = rawItem?.zoneNameKm || catInfo.nameKm || category;

    return {
      isValid: true,
      raw: trimmed,
      store,
      category,
      categoryInfo: catInfo,
      round,
      side: sideCode,
      sideNameEn,
      sideNameKm,
      block,
      cell,
      position,
      shelfEnd: block,
      cellInShelfEnd: cell,
      positionFromLeft: position,
      categoryDesc,
      categoryEn,
      categoryKm,
      zoneNameEn,
      zoneNameKm,
      barcode: rawItem?.barcode || trimmed,
      remark: rawItem?.remark || '',
      summaryEn: `Store ${store} (B'Groceries) • Cat ${category} (${categoryEn}) • Round ${round} • Side ${sideNameEn} • Gondola / Table Bay ${block} • Cell ${cell} • Pos ${position} (from left)`,
      summaryKm: `ហាង ${store} • ប្រភេទ ${category} (${categoryKm}) • ជួរ ${round} • ផ្នែក ${sideNameKm} • ក្បាលកោះ/តុ ${block} • ក្រឡា ${cell} • ទីតាំង ${position} (ពីឆ្វេង)`,
    };
  }

  // Stock Room or short/custom format parsing (e.g. R1-R1-S1, SR-01-B01-S01, SR-GRC-R1-R1-S1)
  if (parts.length >= 2) {
    let rack = 'R1';
    let level = 'R1';
    let slot = 'S1';
    let catCode = 'STOCK';

    if (parts.length === 2) {
      rack = parts[0];
      slot = parts[1];
    } else if (parts.length === 3) {
      if (parts[0].toUpperCase() === 'SR') {
        catCode = parts[1];
        slot = parts[2];
        level = 'R1';
        rack = 'R1';
      } else {
        rack = parts[0];
        level = parts[1];
        slot = parts[2];
      }
    } else if (parts.length === 4) {
      // e.g. SR-R1-R1-S1 or SR-01-B01-S01
      if (parts[0].toUpperCase() === 'SR') {
        rack = parts[1];
        level = parts[2];
        slot = parts[3];
      } else {
        catCode = parts[0];
        rack = parts[1];
        level = parts[2];
        slot = parts[3];
      }
    } else if (parts.length >= 5) {
      // e.g. BG01-SR-R1-R1-S1
      rack = parts[parts.length - 3];
      level = parts[parts.length - 2];
      slot = parts[parts.length - 1];
    }

    // Convert any legacy "G1", "G2", "G3", "G4" to "R1", "R2", "R3", "R4" for stock room levels
    if (/^G(\d+)$/i.test(level)) {
      level = 'R' + RegExp.$1;
    } else if (/^LVL-?(\d+)$/i.test(level)) {
      level = 'R' + RegExp.$1;
    }

    const catInfo = CATEGORY_METADATA[catCode] || CATEGORY_METADATA.STOCK || {
      code: 'STOCK',
      icon: '📦',
      nameEn: 'Stock Room Reserve',
      nameKm: 'ឃ្លាំងស្តុកបម្រុង',
      color: '#a855f7',
      bg: 'rgba(168, 85, 247, 0.12)',
    };

    const categoryEn = rawItem?.categoryEn || rawItem?.categoryDesc || catInfo.nameEn || 'Stock Room Reserve';
    const categoryKm = rawItem?.categoryKm || catInfo.nameKm || 'ឃ្លាំងស្តុកបម្រុង';
    const categoryDesc = rawItem?.categoryDesc || `${categoryEn} ${categoryKm}`.trim();

    return {
      isValid: true,
      isStock: true,
      raw: trimmed,
      store: parts[0]?.startsWith('BG') ? parts[0] : 'BG01',
      category: catCode,
      categoryInfo: catInfo,
      round: rack,
      side: 'L',
      sideNameEn: 'Both Sides / Main',
      sideNameKm: 'សងខាង / ចម្បង',
      block: level,
      cell: slot,
      position: 'P01',
      shelfEnd: level,
      cellInShelfEnd: slot,
      positionFromLeft: 'P01',
      categoryDesc,
      categoryEn,
      categoryKm,
      zoneNameEn: rawItem?.zoneName || catInfo.nameEn,
      zoneNameKm: rawItem?.zoneNameKm || catInfo.nameKm,
      barcode: rawItem?.barcode || trimmed,
      remark: rawItem?.remark || '',
      summaryEn: `Stock Room • Rack ${rack} • Level ${level} • Slot ${slot}`,
      summaryKm: `ឃ្លាំងស្តុក • ធ្នើរ ${rack} • ជាន់ ${level} • ទីតាំង ${slot}`,
    };
  }

  return {
    isValid: false,
    raw: code,
    summaryEn: code,
    summaryKm: code,
  };
}

export function formatLocationCode({ store = 'BG01', category = 'GRC', round = 'AW1', side = 'L', block = 'B01', cell = 'S01', position = 'P01' }) {
  const normSide = side.toUpperCase().startsWith('R') ? 'R' : 'L';
  const normBlock = block.toUpperCase().startsWith('B') || block.toUpperCase().startsWith('C') ? block.toUpperCase() : `B${String(block).padStart(2, '0')}`;
  const normCell = cell.toUpperCase().startsWith('S') ? cell.toUpperCase() : `S${String(cell).padStart(2, '0')}`;
  const normPos = position.toUpperCase().startsWith('P') ? position.toUpperCase() : `P${String(position).padStart(2, '0')}`;
  return `${store}-${category}-${round}-${normSide}-${normBlock}-${normCell}-${normPos}`;
}

/**
 * Builds the complete structured database (zones, tables, floors, blocks, products, mappings)
 * from the real B'Groceries Planogram raw rows.
 */
export function buildPlanogramDB(rawItems = REAL_PLANOGRAM_ITEMS, options = { includeStockRoom: false }) {
  // 1. Build categories / products list from rawItems
  const categoryMap = new Map();
  for (const s of rawItems) {
    const desc = s.categoryDesc || s.categoryEn;
    if (desc && !categoryMap.has(desc)) {
      const zInfo = CATEGORY_METADATA[s.zone] || {};
      categoryMap.set(desc, {
        id: `cat-${desc.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        name: s.categoryEn || desc,
        nameKm: s.categoryKm || '',
        description: desc,
        zone: s.zone,
        zoneName: s.zoneName || zInfo.nameEn || s.zone,
        color: zInfo.color || '#77BC1F',
      });
    }
  }
  const products = Array.from(categoryMap.values());

  // Separate STORE items and STOCK_ROOM items
  const storeItems = rawItems.filter(
    (s) => locationArea(s) === 'STORE'
  );
  const stockItems = rawItems.filter(
    (s) => locationArea(s) !== 'STORE'
  );

  // 2. Build STORE structure
  const zones = [];
  const tables = [];
  const floors = [];
  const blocks = [];
  const locationCodes = [];

  const zoneMap = new Map();
  let zNum = 1;

  for (const s of storeItems) {
    const zCode = s.zone || 'GRC';
    if (!zoneMap.has(zCode)) {
      const zid = `zone-${zCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const zInfo = CATEGORY_METADATA[zCode] || {};
      const z = {
        id: zid,
        area: 'STORE',
        number: zNum++,
        code: zCode,
        nameEn: s.zoneName ? `${zCode} - ${s.zoneName}` : `${zCode} - ${zInfo.nameEn || zCode}`,
        nameKm: s.zoneNameKm || zInfo.nameKm || `តំបន់ ${s.zoneName || zCode}`,
      };
      zoneMap.set(zCode, z);
      zones.push(z);
    }
  }

  const tableMap = new Map();
  let tNum = 1;
  for (const s of storeItems) {
    const zCode = s.zone || 'GRC';
    const rCode = s.round || 'A01';
    const sCode = s.side || 'L';
    const z = zoneMap.get(zCode) || zones[0];
    const tKey = `${z.id}__${rCode}__${sCode}`;
    if (!tableMap.has(tKey)) {
      const tid = `tbl-${z.code.toLowerCase().replace(/[^a-z0-9]/g, '')}-${rCode.toLowerCase()}-${sCode.toLowerCase()}`;
      const sideLabel = sCode === 'L' ? 'Left' : sCode === 'R' ? 'Right' : sCode;
      const sideKm = sCode === 'L' ? 'ឆ្វេង' : sCode === 'R' ? 'ស្តាំ' : sCode;
      const t = {
        id: tid,
        zoneId: z.id,
        number: tNum++,
        code: `${rCode}-${sCode}`,
        round: rCode,
        side: sCode,
        nameEn: `Round ${rCode} (${sideLabel})`,
        nameKm: `ជួរ ${rCode} (${sideKm})`,
      };
      tableMap.set(tKey, t);
      tables.push(t);
    }
  }

  const floorMap = new Map();
  let fNum = 1;
  for (const s of storeItems) {
    const zCode = s.zone || 'GRC';
    const rCode = s.round || 'A01';
    const sCode = s.side || 'L';
    const bCode = s.block || 'B01';
    const z = zoneMap.get(zCode) || zones[0];
    const tKey = `${z.id}__${rCode}__${sCode}`;
    const t = tableMap.get(tKey) || tables[0];
    const fKey = `${t.id}__${bCode}`;
    if (!floorMap.has(fKey)) {
      const fid = `flr-${t.id}-${bCode.toLowerCase()}`;
      const f = {
        id: fid,
        tableId: t.id,
        number: fNum++,
        code: bCode,
        blockName: bCode,
        nameEn: `Block ${bCode}`,
        nameKm: `ប្លុក ${bCode}`,
      };
      floorMap.set(fKey, f);
      floors.push(f);
    }
  }

  let bNum = 1;
  for (const s of storeItems) {
    const zCode = s.zone || 'GRC';
    const rCode = s.round || 'A01';
    const sCode = s.side || 'L';
    const bCode = s.block || 'B01';
    const z = zoneMap.get(zCode) || zones[0];
    const tKey = `${z.id}__${rCode}__${sCode}`;
    const t = tableMap.get(tKey) || tables[0];
    const fKey = `${t.id}__${bCode}`;
    const f = floorMap.get(fKey) || floors[0];
    const prod = categoryMap.get(s.categoryDesc || s.categoryEn);

    const bid = `blk-${s.code.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

    blocks.push({
      id: bid,
      floorId: f.id,
      number: bNum++,
      code: s.code,
      locationCode: s.code,
      cell: s.cell,
      position: s.position,
      categoryDesc: s.categoryDesc,
      categoryEn: s.categoryEn || prod?.name || s.categoryDesc,
      categoryKm: s.categoryKm || prod?.nameKm || s.categoryDesc,
      productId: prod ? prod.id : null,
    });

    locationCodes.push({
      id: `loc-${s.code.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      code: s.code,
      fullCode: s.code,
      store: s.store || 'BG01',
      storeName: s.storeName || "សាខាទី១ (B' Groceries Hyperstore)",
      zone: zCode,
      zoneName: s.zoneName || z.nameEn,
      zoneNameKm: s.zoneNameKm || z.nameKm,
      round: rCode,
      aisle: rCode,
      side: sCode,
      block: bCode,
      bay: bCode,
      cell: s.cell,
      shelf: s.cell,
      position: s.position,
      categoryDesc: s.categoryDesc || '',
      categoryEn: s.categoryEn || prod?.name || s.categoryDesc,
      categoryKm: s.categoryKm || prod?.nameKm || s.categoryDesc,
      barcode: s.barcode || s.code,
      remark: s.remark || '',
      area: 'STORE',
      status: 'ACTIVE',
      productId: prod ? prod.id : null,
      blockId: bid,
    });
  }

  // 3. Build STOCK_ROOM Structure
  const stockBlocks = [];
  if (stockItems.length > 0) {
    // Build stock room structure directly from imported stockItems
    const stockZoneMap = new Map();
    let szNum = 1;
    for (const s of stockItems) {
      const zCode = s.zone || (locationArea(s) === 'WAREHOUSE' ? 'WH-01' : 'SR-WAREHOUSE');
      const zoneKey = `${locationArea(s)}:${zCode}`;
      if (!stockZoneMap.has(zoneKey)) {
        const zid = `stock-zone-${zoneKey.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        const sz = {
          id: zid,
          area: locationArea(s),
          number: szNum++,
          code: zCode,
          nameEn: s.zoneName || 'Stock Room Reserve',
          nameKm: s.zoneNameKm || 'ឃ្លាំងស្តុកបម្រុង',
        };
        stockZoneMap.set(zoneKey, sz);
        zones.push(sz);
      }
    }

    const stockTableMap = new Map();
    let stNum = 1;
    for (const s of stockItems) {
      const zCode = s.zone || (locationArea(s) === 'WAREHOUSE' ? 'WH-01' : 'SR-WAREHOUSE');
      const zoneKey = `${locationArea(s)}:${zCode}`;
      const rCode = s.aisle || s.round || 'R1';
      const sz = stockZoneMap.get(zoneKey) || zones[0];
      const tKey = `${sz.id}__${rCode}`;
      if (!stockTableMap.has(tKey)) {
        const tid = `stock-tbl-${sz.id.toLowerCase().replace(/[^a-z0-9]/g, '')}-${rCode.toLowerCase()}`;
        const st = {
          id: tid,
          zoneId: sz.id,
          number: stNum++,
          code: rCode,
          nameEn: `Rack ${rCode}`,
          nameKm: `ធ្នើរ ${rCode}`,
        };
        stockTableMap.set(tKey, st);
        tables.push(st);
      }
    }

    const stockFloorMap = new Map();
    let sfNum = 1;
    for (const s of stockItems) {
      const zCode = s.zone || (locationArea(s) === 'WAREHOUSE' ? 'WH-01' : 'SR-WAREHOUSE');
      const zoneKey = `${locationArea(s)}:${zCode}`;
      const rCode = s.aisle || s.round || 'R1';
      const bCode = s.bay || s.block || 'R1';
      const sz = stockZoneMap.get(zoneKey) || zones[0];
      const tKey = `${sz.id}__${rCode}`;
      const st = stockTableMap.get(tKey) || tables[0];
      const fKey = `${st.id}__${bCode}`;
      if (!stockFloorMap.has(fKey)) {
        const fid = `stock-flr-${st.id}-${bCode.toLowerCase()}`;
        const sf = {
          id: fid,
          tableId: st.id,
          number: sfNum++,
          code: bCode,
          nameEn: `Level ${bCode}`,
          nameKm: `ជាន់ទី ${bCode}`,
        };
        stockFloorMap.set(fKey, sf);
        floors.push(sf);
      }
    }

    let sbNum = 1;
    for (const s of stockItems) {
      const zCode = s.zone || (locationArea(s) === 'WAREHOUSE' ? 'WH-01' : 'SR-WAREHOUSE');
      const zoneKey = `${locationArea(s)}:${zCode}`;
      const rCode = s.aisle || s.round || 'R1';
      const bCode = s.bay || s.block || 'R1';
      const sz = stockZoneMap.get(zoneKey) || zones[0];
      const tKey = `${sz.id}__${rCode}`;
      const st = stockTableMap.get(tKey) || tables[0];
      const fKey = `${st.id}__${bCode}`;
      const sf = stockFloorMap.get(fKey) || floors[0];

      const sbid = `stock-blk-${s.code.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
      const sb = {
        id: sbid,
        floorId: sf.id,
        number: sbNum++,
        code: s.code,
        locationCode: s.code,
        cell: s.shelf || s.cell,
        productId: null,
      };
      blocks.push(sb);
      if (locationArea(s) === 'STOCK_ROOM') stockBlocks.push(sb);

      locationCodes.push({
        id: `loc-${s.code.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        code: s.code,
        fullCode: s.code,
        store: s.store || 'BG01',
        storeName: "សាខាទី១ (B' Groceries Hyperstore)",
        zone: zCode,
        zoneName: s.zoneName || 'Stock Room',
        zoneNameKm: s.zoneNameKm || 'ឃ្លាំងស្តុក',
        round: rCode,
        aisle: rCode,
        side: s.side || 'L',
        block: bCode,
        bay: bCode,
        cell: s.shelf || s.cell,
        shelf: s.shelf || s.cell,
        position: s.position || 'P01',
        categoryDesc: s.categoryDesc || 'Stock Room Reserve',
        categoryEn: s.categoryEn || 'Stock Room Reserve',
        categoryKm: s.categoryKm || 'ឃ្លាំងស្តុកបម្រុង',
        barcode: s.barcode || s.code,
        remark: s.remark || '',
        area: locationArea(s),
        status: 'ACTIVE',
        linkedStoreLocation: s.linkedStoreLocation || '',
        linkedStoreLocations: s.linkedStoreLocation ? s.linkedStoreLocation.split(',').map((c) => c.trim()).filter(Boolean) : [],
        productId: null,
        blockId: sbid,
      });
    }
  } else if (options && options.includeStockRoom === true) {
    // Default mock stock room reserve racks (160 slots) - only generated when explicitly requested!
    const stockZonesDef = [
      { code: 'SR-GRC', nameEn: 'Grocery Reserve (SR)', nameKm: 'ស្តុកទំនិញស្ងួត' },
      { code: 'SR-PERA', nameEn: 'Cold Room - Perishable (SR)', nameKm: 'បន្ទប់ត្រជាក់ បន្លែ ផ្លែឈើ' },
      { code: 'SR-DD', nameEn: 'Dairy & Chilled Storage (SR)', nameKm: 'ស្តុកទឹកដោះគោ និងត្រជាក់' },
      { code: 'SR-HBC', nameEn: 'Health & Beauty Storage (SR)', nameKm: 'ស្តុកគ្រឿងសម្អាង និងថែទាំ' },
      { code: 'SR-NF', nameEn: 'Non-Food Storage (SR)', nameKm: 'ស្តុកសម្ភារៈប្រើប្រាស់' },
    ];

    let szNum = 1;
    let stNum = 1;
    let sfNum = 1;
    let sbNum = 1;

  for (const szDef of stockZonesDef) {
    const szId = `stock-zone-${szDef.code.toLowerCase()}`;
    const sz = {
      id: szId,
      area: 'STOCK_ROOM',
      number: szNum++,
      code: szDef.code,
      nameEn: szDef.nameEn,
      nameKm: szDef.nameKm,
    };
    zones.push(sz);

    // 2 Racks per zone
    for (let r = 1; r <= 2; r++) {
      const stId = `stock-tbl-${sz.code.toLowerCase()}-r${r}`;
      const st = {
        id: stId,
        zoneId: sz.id,
        number: stNum++,
        code: `RACK-${String(r).padStart(2, '0')}`,
        nameEn: `Rack ${r}`,
        nameKm: `ធ្នើរ ${r}`,
      };
      tables.push(st);

      // 4 Shelf Levels per rack (R1, R2, R3, R4)
      for (let lvl = 1; lvl <= 4; lvl++) {
        const sfId = `stock-flr-${st.id}-lvl${lvl}`;
        const sf = {
          id: sfId,
          tableId: st.id,
          number: sfNum++,
          code: `R${lvl}`,
          nameEn: `Level R${lvl}`,
          nameKm: `ជាន់ទី ${lvl} (R${lvl})`,
        };
        floors.push(sf);

        // 4 Pallet/Bin slots per level
        for (let bin = 1; bin <= 4; bin++) {
          const sbId = `stock-blk-${sf.id}-bin${bin}`;
          const binCode = `${szDef.code}-R${String(r).padStart(2, '0')}-L${lvl}-B${String(bin).padStart(2, '0')}`;
          const sb = {
            id: sbId,
            floorId: sf.id,
            number: sbNum++,
            code: binCode,
            locationCode: binCode,
            productId: null,
          };
          blocks.push(sb);
          stockBlocks.push(sb);

          locationCodes.push({
            id: `loc-${sbId}`,
            code: binCode,
            fullCode: binCode,
            store: 'BG01',
            storeName: "សាខាទី១ (B' Groceries Hyperstore)",
            zone: szDef.code,
            zoneName: szDef.nameEn,
            zoneNameKm: szDef.nameKm,
            round: `R${String(r).padStart(2, '0')}`,
            aisle: `R${String(r).padStart(2, '0')}`,
            side: 'BOTH',
            block: `B${String(bin).padStart(2, '0')}`,
            bay: `B${String(bin).padStart(2, '0')}`,
            cell: `S${String(bin).padStart(2, '0')}`,
            shelf: `R${lvl}`,
            position: 'P01',
            categoryDesc: szDef.nameEn,
            categoryEn: szDef.nameEn,
            categoryKm: szDef.nameKm,
            barcode: binCode,
            remark: 'Stock Room Reserve Rack',
            area: 'STOCK_ROOM',
            status: 'ACTIVE',
            productId: null,
            blockId: sbId,
          });
        }
      }
    }
  }
}

  // 4. Initial Refill Mappings
  const mappings = [];

  // 4a. Connect blocks that have explicit linked store or stock room locations from Excel
  for (const sb of stockBlocks) {
    const sItem = stockItems.find((it) => it.code === sb.code);
    if (sItem?.linkedStoreLocation) {
      const linkedStoreCodes = sItem.linkedStoreLocation.split(',').map((s) => s.trim().toUpperCase());
      for (const sc of linkedStoreCodes) {
        const matchingStoreBlock = blocks.find((b) => (b.code || '').toUpperCase() === sc);
        if (matchingStoreBlock && !mappings.some((m) => m.storeBlockId === matchingStoreBlock.id && m.stockBlockId === sb.id)) {
          mappings.push({
            id: `map-link-${mappings.length + 1}`,
            code: `MS-${String(mappings.length + 1).padStart(2, '0')}`,
            storeBlockId: matchingStoreBlock.id,
            stockBlockId: sb.id,
            productId: matchingStoreBlock.productId || null,
          });
        }
      }
    }
  }

  for (const b of blocks) {
    const stItem = storeItems.find((it) => it.code === b.code);
    if (stItem?.stockRoomLocation) {
      const linkedStockCodes = stItem.stockRoomLocation.split(',').map((s) => s.trim().toUpperCase());
      for (const rCode of linkedStockCodes) {
        const matchingStockBlock = stockBlocks.find((sb) => (sb.code || '').toUpperCase() === rCode);
        if (matchingStockBlock && !mappings.some((m) => m.storeBlockId === b.id && m.stockBlockId === matchingStockBlock.id)) {
          mappings.push({
            id: `map-link-${mappings.length + 1}`,
            code: `MS-${String(mappings.length + 1).padStart(2, '0')}`,
            storeBlockId: b.id,
            stockBlockId: matchingStockBlock.id,
            productId: b.productId || null,
          });
        }
      }
    }
  }

  // 4b. Fill initial paired refill mappings if fewer than 25 exist
  if (mappings.length < 25) {
    const storeBlocksWithProduct = blocks.filter(
      (b) => b.productId && zones.find((z) => z.id === tables.find((t) => t.id === floors.find((f) => f.id === b.floorId)?.tableId)?.zoneId)?.area === 'STORE',
    );
    const mapCount = Math.min(stockBlocks.length, 25);
    for (let i = 0; i < mapCount; i++) {
      const sBlock = storeBlocksWithProduct[i];
      const rBlock = stockBlocks[i];
      if (sBlock && rBlock && !mappings.some((m) => m.storeBlockId === sBlock.id && m.stockBlockId === rBlock.id)) {
        rBlock.productId = sBlock.productId;
        mappings.push({
          id: `map-${mappings.length + 1}`,
          code: `MS-${String(mappings.length + 1).padStart(2, '0')}`,
          storeBlockId: sBlock.id,
          stockBlockId: rBlock.id,
          productId: sBlock.productId,
        });
      }
    }
  }

  return {
    zones,
    tables,
    floors,
    blocks,
    products,
    mappings,
    locationCodes,
  };
}

/**
 * Extracts clean 7-part location code even if concatenated with description.
 */
export function extractCleanLocationCode(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const stripped = raw.trim().replace(/^\*+|\*+$/g, '').replace(/\s*-\s*/g, '-').trim();
  const match = stripped.match(/(BG\d{2}-[A-Za-z0-9& ]+-[A-Za-z0-9]+-[LRlr]-[A-Za-z0-9]+-[A-Za-z0-9]+-[A-Za-z0-9]+|R\d+(?:[-_][A-Za-z0-9]+)+|SR-[A-Za-z0-9\-]+)/i);
  if (match) {
    const parts = match[1].split('-');
    if (parts.length >= 7) {
      const store = parts[0].trim().toUpperCase();
      const zone = parts[1].trim().toUpperCase();
      const round = parts[2].trim().toUpperCase();
      const side = parts[3].trim().toUpperCase().charAt(0);
      const block = parts[4].trim().toUpperCase();
      const cell = parts[5].trim().toUpperCase();
      const posMatch = parts[6].match(/^(P\d+)/i);
      const pos = posMatch ? posMatch[1].toUpperCase() : parts[6].split(/\s+/)[0].toUpperCase();
      return `${store}-${zone}-${round}-${side}-${block}-${cell}-${pos}`;
    }
    return match[1].toUpperCase();
  }
  return '';
}

/**
 * Parses any worksheet from an Excel workbook and auto-detects column layout.
 */
export function parseSheetData(ws, sheetName = '') {
  if (!ws) return { totalRows: 0, items: [], duplicates: [] };
  const json = XLSX.utils.sheet_to_json(ws, { header: 1 });
  let headerRowIdx = -1;
  let codeCol = 0;
  let catCol = -1;
  let barcodeCol = -1;
  let zoneCol = -1;
  let roundCol = -1;
  let sideCol = -1;
  let blockCol = -1;
  let cellCol = -1;
  let posCol = -1;
  let linkedStoreCol = -1;
  let stockRoomCol = -1;
  let remarkCol = -1;
  let bestScore = -1;

  for (let r = 0; r < Math.min(json.length, 10); r++) {
    const row = json[r];
    if (!row || !Array.isArray(row)) continue;
    let score = 0;
    let rCodeCol = -1;
    let rCatCol = -1;
    let rBarcodeCol = -1;
    let rZoneCol = -1;
    let rRoundCol = -1;
    let rSideCol = -1;
    let rBlockCol = -1;
    let rCellCol = -1;
    let rPosCol = -1;
    let rLinkedStoreCol = -1;
    let rStockRoomCol = -1;
    let rRemarkCol = -1;

    row.forEach((cell, idx) => {
      if (typeof cell === 'string') {
        const lower = cell.toLowerCase().trim();
        if (lower.includes('location code') || lower.includes('full location') || lower === 'code') {
          score += 3;
          if (rCodeCol === -1 || (!lower.includes('&') && !lower.includes('category'))) {
            rCodeCol = idx;
          }
        }
        if (lower.includes('catecory') || lower.includes('category') || lower.includes('merchandise')) {
          score += 2;
          rCatCol = idx;
        }
        if (lower.includes('barcode')) rBarcodeCol = idx;
        if (lower === 'zone') rZoneCol = idx;
        if (lower === 'aisle' || lower === 'round' || lower === 'rack') rRoundCol = idx;
        if (lower === 'side') rSideCol = idx;
        if (lower === 'bay' || lower === 'block' || lower === 'level' || lower === 'tier') rBlockCol = idx;
        if (lower === 'shelf' || lower === 'cell' || lower === 'slot') rCellCol = idx;
        if (lower === 'position') rPosCol = idx;
        if (lower.includes('linked store') || lower.includes('main store') || lower.includes('ទីតាំងហាង')) {
          rLinkedStoreCol = idx;
        }
        if (lower.includes('stock room') || lower.includes('warehouse') || lower.includes('ឃ្លាំងស្តុក')) {
          rStockRoomCol = idx;
        }
        if (lower.includes('remark') || lower.includes('note') || lower.includes('hero product') || lower.includes('ចំណាំ')) {
          rRemarkCol = idx;
        }
      }
    });

    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = r;
      codeCol = rCodeCol >= 0 ? rCodeCol : 0;
      catCol = rCatCol;
      barcodeCol = rBarcodeCol;
      zoneCol = rZoneCol;
      roundCol = rRoundCol;
      sideCol = rSideCol;
      blockCol = rBlockCol;
      cellCol = rCellCol;
      posCol = rPosCol;
      linkedStoreCol = rLinkedStoreCol;
      stockRoomCol = rStockRoomCol;
      remarkCol = rRemarkCol;
    }
  }

  const items = [];
  const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
  const codeMap = new Map();
  const duplicates = [];

  for (let r = startRow; r < json.length; r++) {
    const row = json[r];
    if (!row || !Array.isArray(row)) continue;

    let rawCode = '';
    if (row[codeCol]) {
      const c = extractCleanLocationCode(String(row[codeCol]));
      if (c) rawCode = c;
    }
    if (!rawCode) {
      for (let c = 0; c < row.length; c++) {
        const clean = extractCleanLocationCode(String(row[c]));
        if (clean) {
          rawCode = clean;
          break;
        }
      }
    }
    if (!rawCode) continue;

    const cleanCode = rawCode;

    let catDesc = '';
    if (catCol >= 0 && row[catCol]) {
      catDesc = String(row[catCol]).trim();
    } else if (row.length >= 11 && row[10]) {
      catDesc = String(row[10]).trim();
    } else if (row.length >= 3 && row[2]) {
      catDesc = String(row[2]).trim();
    } else if (row.length >= 2 && row[1] && !String(row[1]).startsWith('*')) {
      catDesc = String(row[1]).trim();
    }

    // Check for duplicate location code within this worksheet
    if (codeMap.has(cleanCode)) {
      const first = codeMap.get(cleanCode);
      const cleaned = cleanCategory(catDesc);
      duplicates.push({
        code: cleanCode,
        rawCode,
        excelRow: r + 1,
        firstSeenRow: first.excelRow,
        categoryDesc: catDesc || first.categoryDesc,
        categoryEn: cleaned.en || first.categoryEn,
        categoryKm: cleaned.km || first.categoryKm,
        sheetName,
      });
      continue;
    }

    const parsed = parseLocationCode(cleanCode);
    const parts = cleanCode.split('-');
    const isSR =
      cleanCode.startsWith('SR-') ||
      /^R\d+[-_]/i.test(cleanCode) ||
      /stock|rack|reserve|ឃ្លាំង/i.test(sheetName);

    const store = (parts[0]?.startsWith('BG') ? parts[0] : (parsed?.store || 'BG01'));
    const zone = (zoneCol >= 0 && row[zoneCol]) ? String(row[zoneCol]).trim() : (parsed?.category || (isSR ? 'SR-WAREHOUSE' : (parts[1] || 'GRC')));
    const round = (roundCol >= 0 && row[roundCol]) ? String(row[roundCol]).trim() : (parsed?.round || (isSR ? (cleanCode.startsWith('R') ? parts[0] : 'R1') : (parts[2] || 'R01')));
    const side = (sideCol >= 0 && row[sideCol]) ? String(row[sideCol]).trim().toUpperCase().charAt(0) : (parsed?.side || (isSR ? 'L' : (parts[3] || 'L')));
    const block = (blockCol >= 0 && row[blockCol]) ? String(row[blockCol]).trim() : (parsed?.block || (isSR && cleanCode.startsWith('R') && parts.length > 1 ? parts[1] : (parts[4] || 'B01')));
    const cell = (cellCol >= 0 && row[cellCol]) ? String(row[cellCol]).trim() : (parsed?.cell || (isSR && cleanCode.startsWith('R') && parts.length > 2 ? parts[2] : (parts[5] || 'S01')));
    const position = (posCol >= 0 && row[posCol]) ? String(row[posCol]).trim() : (parsed?.position || (parts[6] || 'P01'));

    const barcode = (barcodeCol >= 0 && row[barcodeCol]) ? String(row[barcodeCol]).trim() : cleanCode;
    const linkedStoreLocation = (linkedStoreCol >= 0 && row[linkedStoreCol]) ? String(row[linkedStoreCol]).trim() : (parsed?.linkedStoreLocation || '');
    const stockRoomLocation = (stockRoomCol >= 0 && row[stockRoomCol]) ? String(row[stockRoomCol]).trim() : (parsed?.stockRoomLocation || '');
    const remark = (remarkCol >= 0 && row[remarkCol]) ? String(row[remarkCol]).trim() : (parsed?.remark || '');
    const cleaned = cleanCategory(catDesc || parsed?.categoryDesc || '');
    const zInfo = CATEGORY_METADATA[zone] || {};

    const item = {
      code: cleanCode,
      excelRow: r + 1,
      store,
      storeName: "សាខាទី១ (B' Groceries Hyperstore)",
      zone,
      zoneName: zInfo.nameEn || (isSR ? 'Stock Room' : zone),
      zoneNameKm: zInfo.nameKm || (isSR ? 'ឃ្លាំងស្តុក' : zone),
      round,
      side,
      block,
      cell,
      position,
      categoryDesc: catDesc || parsed?.categoryDesc || (isSR ? 'Stock Room Reserve' : ''),
      categoryEn: cleaned.en || parsed?.categoryEn || catDesc || (isSR ? 'Stock Room Reserve' : ''),
      categoryKm: cleaned.km || parsed?.categoryKm || (isSR ? 'ឃ្លាំងស្តុកបម្រុង' : ''),
      barcode,
      area: isSR ? 'STOCK_ROOM' : 'STORE',
      linkedStoreLocation,
      stockRoomLocation,
      remark,
    };

    codeMap.set(cleanCode, {
      excelRow: r + 1,
      categoryDesc: catDesc,
      categoryEn: cleaned.en,
      categoryKm: cleaned.km,
      item,
    });
    items.push(item);
  }

  return {
    totalRows: json.length,
    items,
    duplicates,
  };
}

/**
 * Inspects all sheets in an Excel workbook and reports exact row counts, valid slots, and categories.
 */
export function inspectPlanogramExcelWorkbook(buffer) {
  const wb = readImportWorkbook(buffer);
  const sheets = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const parsed = parseSheetData(ws, sheetName);
    if (parsed.items.length > 0) {
      sheets.push({
        name: sheetName,
        totalRows: parsed.totalRows,
        validSlots: parsed.items.length,
        storeSlots: parsed.items.filter((i) => i.area === 'STORE').length,
        stockRoomSlots: parsed.items.filter((i) => i.area === 'STOCK_ROOM').length,
        categoriesCount: new Set(parsed.items.map((i) => i.categoryDesc || i.categoryEn)).size,
        departmentsCount: new Set(parsed.items.map((i) => i.zone)).size,
        duplicates: parsed.duplicates,
        duplicatesCount: parsed.duplicates.length,
        items: parsed.items,
        sample: parsed.items.slice(0, 5),
      });
    }
  }

  let combined = null;
  if (sheets.length > 1) {
    const seenMap = new Map();
    const uniqueCombined = [];
    const combinedDuplicates = [];
    const sortedForMerge = [...sheets].sort((a, b) => {
      const aIsTable = a.name.toLowerCase().includes('table');
      const bIsTable = b.name.toLowerCase().includes('table');
      return aIsTable - bIsTable;
    });

    for (const sh of sortedForMerge) {
      // Avoid merging duplicate Table sheet if GRC NF is present
      if (sh.name.toLowerCase().includes('table') && sheets.some((s) => s.name.includes('GRC NF'))) {
        continue;
      }
      for (const item of sh.items) {
        if (!seenMap.has(item.code)) {
          seenMap.set(item.code, { sheetName: sh.name, excelRow: item.excelRow, item });
          uniqueCombined.push(item);
        } else {
          const first = seenMap.get(item.code);
          combinedDuplicates.push({
            code: item.code,
            rawCode: item.code,
            excelRow: item.excelRow,
            firstSeenRow: first.excelRow,
            firstSeenSheet: first.sheetName,
            sheetName: sh.name,
            categoryDesc: item.categoryDesc,
            categoryEn: item.categoryEn,
            categoryKm: item.categoryKm,
          });
        }
      }
    }

    combined = {
      name: '__COMBINED__',
      label: `All Unique Store Aisles Combined (${uniqueCombined.length} slots)`,
      totalRows: sheets.reduce((acc, s) => acc + s.totalRows, 0),
      validSlots: uniqueCombined.length,
      storeSlots: uniqueCombined.filter((i) => i.area === 'STORE').length,
      stockRoomSlots: uniqueCombined.filter((i) => i.area === 'STOCK_ROOM').length,
      categoriesCount: new Set(uniqueCombined.map((i) => i.categoryDesc || i.categoryEn)).size,
      departmentsCount: new Set(uniqueCombined.map((i) => i.zone)).size,
      duplicates: combinedDuplicates,
      duplicatesCount: combinedDuplicates.length,
      items: uniqueCombined,
      sample: uniqueCombined.slice(0, 5),
    };
  }

  return {
    wb,
    sheetNames: wb.SheetNames,
    sheets,
    combined,
  };
}

/**
 * Parses an Excel Workbook file buffer and builds the complete planogram DB
 * for a specific selected sheet or the combined layout.
 */
export function parsePlanogramExcelFile(buffer, targetSheetName = null, options = { includeStockRoom: false }) {
  const inspection = inspectPlanogramExcelWorkbook(buffer);
  if (inspection.sheets.length === 0) {
    throw new Error('No valid location codes (starting with BG01-) were found in this Excel file.');
  }

  let itemsToUse = [];
  if (targetSheetName && targetSheetName !== '__COMBINED__') {
    const selected = inspection.sheets.find((s) => s.name === targetSheetName);
    if (!selected) {
      throw new Error(`Sheet "${targetSheetName}" not found in Excel file.`);
    }
    itemsToUse = selected.items;
  } else if (targetSheetName === '__COMBINED__' && inspection.combined) {
    itemsToUse = inspection.combined.items;
  } else {
    itemsToUse = inspection.combined ? inspection.combined.items : inspection.sheets[0].items;
  }

  return buildPlanogramDB(itemsToUse, options);
}

/**
 * Normalizes any value (string, array of strings, comma-separated list, etc.)
 * into a clean, flat array of non-empty trimmed strings.
 */
export function toLocationArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .flat(Infinity)
      .filter(Boolean)
      .map((s) => String(s).trim())
      .filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [String(val).trim()].filter(Boolean);
}

/** Compatibility entry point used by planogram lists and scanner views. */
export function findLinkedStockRoomInfo(locCode, block, db) {
  return resolveLocationConnections(locCode, block, db);
}
