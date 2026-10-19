import { exportStyledExcel } from '../utils/excelExport';

const AUDIT_STORAGE_KEY = 'store_mapping_audit_posts_v3';
const AUDIT_CLEARED_FLAG_KEY = 'store_mapping_audit_explicitly_cleared';

const ZONE_LABELS = {
  GRC: 'Grocery (GRC)',
  DD: 'Daily & Dairy (D&D)',
  'D&D': 'Daily & Dairy (D&D)',
  PERA: 'Perishable (PERA)',
  PER: 'Perishable (PER)',
  NF: 'Non-Food (NF)',
  HBC: 'Health & Beauty (HBC)',
  PRO: 'Special Promotion (PRO)',
  BEV: 'Beverages (BEV)',
  SNK: 'Snacks & Confectionery (SNK)',
  FRZ: 'Frozen Foods (FRZ)',
  SR: 'Stock Room Reserve (SR)',
  WH: 'Warehouse Bulk (WH)',
};

const SIDE_LABELS = {
  N: 'North Side (N)',
  S: 'South Side (S)',
  E: 'East Side (E)',
  W: 'West Side (W)',
  L: 'Left Side (L)',
  R: 'Right Side (R)',
  F: 'Front Gondola (F)',
  B: 'Back Wall (B)',
};

/**
 * Parses a store or stock room location code into detailed coordinate anatomy
 */
export function parseLocationAnatomy(locationCode = '', postData = {}) {
  const code = String(locationCode || 'GEN-01').trim().toUpperCase();
  const parts = code.split('-').filter(Boolean);

  const isStockRoom =
    postData.area === 'STOCK_ROOM' ||
    code.startsWith('SR-') ||
    /^R\d+-G\d+/i.test(code);
  const isWarehouse =
    postData.area === 'WAREHOUSE' ||
    code.startsWith('WH');

  const area = isWarehouse ? 'WAREHOUSE' : isStockRoom ? 'STOCK_ROOM' : 'STORE';

  if (isStockRoom && /^R\d+-G\d+/i.test(code)) {
    return {
      area: 'STOCK_ROOM',
      storeCode: 'BG01-SR',
      zone: postData.zone || 'Stock Room Reserve',
      aisle: postData.aisle || parts[0] || 'R1',
      side: postData.side || 'Reserve Rack',
      bay: postData.bay || parts[1] || 'G1',
      shelf: postData.shelf || parts[2] || 'S1',
      position: postData.position || parts[3] || 'Bin 01',
    };
  }

  let idx = 0;
  let storeCode = 'BG01';
  if (parts[0] && /^BG\d+/i.test(parts[0])) {
    storeCode = parts[0];
    idx = 1;
  }

  const rawZone = parts[idx] || 'GRC';
  const rawAisle = parts[idx + 1] || 'R01';
  const rawSide = parts[idx + 2] || 'S';
  const rawBay = parts[idx + 3] || 'B01';
  const rawShelf = parts[idx + 4] || 'C01';
  const rawPos = parts[idx + 5] || 'P01';

  return {
    area,
    storeCode,
    zone: postData.zone || ZONE_LABELS[rawZone] || postData.productCategory || rawZone,
    aisle: postData.aisle || rawAisle,
    side: postData.side || SIDE_LABELS[rawSide] || rawSide,
    bay: postData.bay || rawBay,
    shelf: postData.shelf || rawShelf,
    position: postData.position || rawPos,
  };
}

/**
 * Determines operational shift label from ISO timestamp
 */
export function resolveShiftFromTimestamp(isoStr) {
  try {
    const d = isoStr ? new Date(isoStr) : new Date();
    const hr = d.getHours();
    if (hr >= 6 && hr < 14) return '☀️ Morning Shift (06:00–14:00)';
    if (hr >= 14 && hr < 22) return '🌆 Afternoon Shift (14:00–22:00)';
    return '🌙 Night Shift (22:00–06:00)';
  } catch {
    return '☀️ Morning Shift (06:00–14:00)';
  }
}

/**
 * Enriches any audit post with comprehensive operational, product, batch, and location metadata
 */
export function enrichAuditPost(post) {
  if (!post || typeof post !== 'object') return post;
  const anatomy = parseLocationAnatomy(post.locationCode, post);
  const isDeduct =
    post.type === 'DEDUCT' ||
    post.operationType === 'DEDUCT' ||
    Number(post.quantityChange) < 0 ||
    (post.note && post.note.includes('[Deduction/Issue:')) ||
    (Array.isArray(post.tags) && (post.tags.includes('#StockDeduct') || post.tags.includes('#InventoryReduction')));

  const defaultStockRoomMap = {
    'GRC-R01-S-B02-C01-P03': 'R1-G1-S1 (SR-Z1-B02)',
    'DD-R02-N-B01-C02-P04': 'R2-G1-S2 (Cold Room CR-01)',
    'PRO-R01-S-B04-C03-P01': 'R1-G3-S1 (Promo Staging)',
    'GRC-R03-S-B01-C01-P05': 'R1-G2-S3 (Dry Reserve)',
    'PERA-R01-N-B02-C01-P01': 'CR-G1-S1 (Chiller Reserve)',
    'NF-R01-S-B03-C02-P02': 'R3-G2-S2 (Non-Food Rack)',
  };

  const stockRoomCode =
    post.stockRoomCode ||
    defaultStockRoomMap[post.locationCode] ||
    (anatomy.area === 'STOCK_ROOM' ? post.locationCode : `R1-G1-${anatomy.shelf || 'S1'}`);

  const sourceLocation =
    post.sourceLocation ||
    (anatomy.area === 'STOCK_ROOM'
      ? (post.supplierName || 'Central Supplier Dock')
      : `Stock Room ${stockRoomCode}`);

  const cleanSuffix = String(post.id || '8900').replace(/[^0-9A-Z]/gi, '').slice(-6).toUpperCase();

  return {
    ...post,
    locationAnatomy: anatomy,
    area: post.area || anatomy.area,
    storeCode: post.storeCode || anatomy.storeCode,
    zone: post.zone || anatomy.zone,
    aisle: post.aisle || anatomy.aisle,
    side: post.side || anatomy.side,
    bay: post.bay || anatomy.bay,
    shelf: post.shelf || anatomy.shelf,
    position: post.position || anatomy.position,
    stockRoomCode,
    sourceLocation,
    targetDestination:
      post.targetDestination ||
      (isDeduct ? 'Write-Off / Issue Dispatch' : `Main Store Shelf (${post.locationCode || 'GEN-01'})`),
    batchLot: post.batchLot || `LOT-2026-${cleanSuffix.slice(0, 3) || '10A'}`,
    expiryDate: post.expiryDate || '2027-12-31',
    barcode: post.barcode || `8851959${String(cleanSuffix.charCodeAt(0) || 13).padStart(2, '0')}2012`,
    brand: post.brand || post.productCategory || "B'Groceries Selection",
    movementId: post.movementId || `MOV-${cleanSuffix}`,
    shift: post.shift || resolveShiftFromTimestamp(post.createdAt),
    branchName: post.branchName || "B'Groceries Main Store (BG01)",
    reason:
      post.reason ||
      (isDeduct
        ? 'Inventory Issue / Write-Off'
        : post.type === 'DISCREPANCY'
        ? 'Physical Count Variance Investigation'
        : post.type === 'RELOCATION'
        ? 'Merchandising Planogram Relocation'
        : post.type === 'EXPIRY_CHECK'
        ? 'FIFO & Shelf Life Compliance Audit'
        : post.type === 'STOCK_AUDIT'
        ? 'Scheduled Physical Cycle Count'
        : 'Floor Shelf Replenishment (Stock Room ➔ Store)'),
    sopChecklist:
      Array.isArray(post.sopChecklist) && post.sopChecklist.length > 0
        ? post.sopChecklist
        : isDeduct
        ? ['Physical Count Verified', 'Reason Code Logged', 'Stock Ledger Adjusted']
        : ['FIFO Standard Rotated', 'Expiry Date Verified', 'QR Shelf Label Scanned', 'Front Facing Aligned'],
    verifiedBy:
      post.verifiedBy ||
      (post.status === 'VERIFIED' || post.status === 'COMPLETED'
        ? 'Store Operations Supervisor'
        : post.status === 'FLAGGED'
        ? 'Escalated to Inventory Control'
        : 'Pending Supervisor Review'),
    photoProof: post.photoProof || post.photo || null,
  };
}

// Pre-seeded internal company audit posts with rich operational metadata
const INITIAL_AUDIT_POSTS = [
  {
    id: 'AUD-8921',
    type: 'REFILL',
    movementId: 'MOV-892101',
    author: {
      id: 2,
      username: 'staff',
      fullName: 'Sophea Chan',
      role: 'SHELF_STAFF',
      avatarBg: '#10b981',
    },
    createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(), // 18 mins ago
    area: 'STORE',
    locationCode: 'GRC-R01-S-B02-C01-P03',
    locationName: 'Grocery · Round 01 · South · Bay 02 · Shelf C01 · Pos P03',
    stockRoomCode: 'R1-G1-S1 (SR-Z1-B02)',
    sourceLocation: 'Stock Room R1-G1-S1',
    targetDestination: 'Store Shelf GRC-R01-S-B02-C01-P03',
    productSku: 'COKE-330',
    barcode: '8851959132012',
    brand: 'Coca-Cola Beverages',
    productName: 'Coca-Cola Original 330ml Sleek Can',
    productCategory: 'Beverages',
    productImage: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=600&h=450&fit=crop',
    photoProof: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=600&h=450&fit=crop',
    batchLot: 'LOT-2026-CC09',
    expiryDate: '2027-12-15',
    quantityBefore: 4,
    quantityAfter: 28,
    quantityChange: 24,
    unit: 'cans',
    status: 'VERIFIED',
    proofBadge: '📸 Shelf Facing Photo Verified',
    reason: 'Scheduled Floor Shelf Replenishment (1 Full Carton)',
    sopChecklist: ['FIFO Standard Rotated', 'Expiry Date Verified (Dec 2027)', 'QR Shelf Tag Scanned', 'Front Facing Aligned'],
    note: 'Restocked 1 full carton (+24 cans) from linked Stock Room R1-G1-S1 (Backroom Bay SR-Z1). Front facings aligned according to FIFO standard, all cans wiped clean, and expiration date confirmed valid through Dec 2027.',
    tags: ['#Refill', '#Beverage', '#FIFO', '#RestockReady', '#StockRoomLinked'],
    likes: ['admin', 'stock', 'itdev'],
    comments: [
      {
        id: 'c-1',
        author: { username: 'admin', fullName: 'Store Manager', role: 'STORE_MANAGER' },
        text: 'Clean and tidy facing, Sophea! Perfect timing right before noon rush.',
        createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
      },
      {
        id: 'c-2',
        author: { username: 'stock', fullName: 'Dara Som', role: 'STOCK_CONTROLLER' },
        text: 'Inventory count updated on warehouse ledger. 2 reserve cartons remaining in Stock Room R1-G1-S1.',
        createdAt: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
      },
    ],
  },
  {
    id: 'AUD-8920',
    type: 'STOCK_AUDIT',
    movementId: 'MOV-892004',
    author: {
      id: 3,
      username: 'stock',
      fullName: 'Dara Som',
      role: 'STOCK_CONTROLLER',
      avatarBg: '#3b82f6',
    },
    createdAt: new Date(Date.now() - 1000 * 60 * 48).toISOString(), // 48 mins ago
    area: 'STORE',
    locationCode: 'DD-R02-N-B01-C02-P04',
    locationName: 'Daily & Dairy · Round 02 · North · Chiller Bay 01 · Tier 2 · Pos P04',
    stockRoomCode: 'R2-G1-S2 (Cold Room CR-01)',
    sourceLocation: 'Chiller Bay DD-R02-N-B01',
    targetDestination: 'Quarantine Write-Off Zone (DMG-412)',
    productSku: 'MILK-1000',
    barcode: '8850124003819',
    brand: 'Farm Fresh Dairy',
    productName: 'Farm Fresh Pure Pasteurized Whole Milk 1L',
    productCategory: 'Daily & Dairy',
    productImage: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&h=450&fit=crop',
    photoProof: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&h=450&fit=crop',
    batchLot: 'LOT-2026-MK42',
    expiryDate: '2026-11-05',
    quantityBefore: 20,
    quantityAfter: 18,
    quantityChange: -2,
    unit: 'bottles',
    status: 'FLAGGED',
    proofBadge: '⚠️ Discrepancy & Damage Logged',
    reason: 'Physical Count Variance — 2 Punctured Seals Quarantined',
    sopChecklist: ['Physical Count Verified', 'Cold Chain Temp Checked (3.8°C)', 'Damaged Units Quarantined', 'Write-Off Claim Filed'],
    note: 'Physical cycle count revealed 18 intact bottles on chiller shelf vs system expected 20. Found 2 cartons damaged during morning pallet unboxing with top seal puncture. Removed from sales floor and logged in write-off quarantine area.',
    tags: ['#StockAudit', '#Discrepancy', '#Quarantine', '#ColdChain', '#DamageReport'],
    likes: ['admin'],
    comments: [
      {
        id: 'c-3',
        author: { username: 'admin', fullName: 'Store Manager', role: 'STORE_MANAGER' },
        text: 'Thanks for flagging this with full batch details, Dara. Supplier credit claim #DMG-412 has been submitted.',
        createdAt: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
      },
    ],
  },
  {
    id: 'AUD-8919',
    type: 'RELOCATION',
    movementId: 'MOV-891902',
    author: {
      id: 4,
      username: 'itdev',
      fullName: 'Alex Chen',
      role: 'IT_DEV',
      avatarBg: '#8b5cf6',
    },
    createdAt: new Date(Date.now() - 1000 * 60 * 140).toISOString(), // 2.3 hours ago
    area: 'STORE',
    locationCode: 'PRO-R01-S-B04-C03-P01',
    locationName: 'Special Promotion · Round 01 · Promotional Gondola 04 · Shelf C03',
    stockRoomCode: 'R1-G3-S1 (Promo Staging)',
    sourceLocation: 'Aisle GRC-R04 Standard Rack ➔ Promo Island B04',
    targetDestination: 'Entrance Promotional Island PRO-R01-S-B04-C03-P01',
    productSku: 'CHIPS-184',
    barcode: '8850718801943',
    brand: "Lay's Frito-Lay",
    productName: "Lay's Classic Salted Crispy Potato Chips 184g",
    productCategory: 'Special Promotion',
    productImage: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=600&h=450&fit=crop',
    photoProof: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=600&h=450&fit=crop',
    batchLot: 'LOT-2026-LY88',
    expiryDate: '2027-05-20',
    quantityBefore: 0,
    quantityAfter: 35,
    quantityChange: 35,
    unit: 'bags',
    status: 'VERIFIED',
    proofBadge: '🏷️ QR Barcode Shelf Affixed',
    reason: 'Weekend Snack Festival Campaign End-Cap Relocation',
    sopChecklist: ['Planogram Slot Mapped', 'QR Label Printed & Affixed', 'Promo Price Talker Installed', 'Stock Room Link Updated'],
    note: 'Relocated SKU to entrance promotional island display for Weekend Snack Festival campaign. Printed and affixed high-contrast QR code label on shelf rail. Planogram mapping and stock room link synced in system.',
    tags: ['#Relocation', '#PromoCampaign', '#Planogram', '#QRTag'],
    likes: ['staff', 'designer', 'admin'],
    comments: [
      {
        id: 'c-4',
        author: { username: 'designer', fullName: 'Sarah Miller', role: 'DESIGNER' },
        text: 'The POP header banner over Gondola 04 looks great with the yellow snack theme!',
        createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
      },
    ],
  },
  {
    id: 'AUD-8918',
    type: 'EXPIRY_CHECK',
    movementId: 'MOV-891807',
    author: {
      id: 5,
      username: 'designer',
      fullName: 'Sarah Miller',
      role: 'DESIGNER',
      avatarBg: '#ec4899',
    },
    createdAt: new Date(Date.now() - 1000 * 60 * 270).toISOString(), // 4.5 hours ago
    area: 'STORE',
    locationCode: 'GRC-R03-S-B01-C01-P05',
    locationName: 'Grocery · Round 03 · South · Bay 01 · Tier 1 · Pos P05',
    stockRoomCode: 'R1-G2-S3 (Dry Reserve)',
    sourceLocation: 'Store Shelf GRC-R03-S-B01-C01-P05',
    targetDestination: 'In-Place FIFO Rotation',
    productSku: 'KETCHUP-500',
    barcode: '0013000006408',
    brand: 'Heinz Condiments',
    productName: 'Heinz Tomato Ketchup Squeeze Bottle 500g',
    productCategory: 'Grocery',
    productImage: 'https://images.unsplash.com/photo-1589367920969-ab8e050bbb04?w=600&h=450&fit=crop',
    photoProof: 'https://images.unsplash.com/photo-1589367920969-ab8e050bbb04?w=600&h=450&fit=crop',
    batchLot: 'LOT-2026-HZ19',
    expiryDate: '2027-10-30',
    quantityBefore: 32,
    quantityAfter: 32,
    quantityChange: 0,
    unit: 'bottles',
    status: 'COMPLETED',
    proofBadge: '✅ Quality & Expiry Verified',
    reason: 'Bi-Weekly Shelf Quality & Expiration Compliance Audit',
    sopChecklist: ['All 32 Units Inspected', 'Earliest Batch Pulled Forward (FIFO)', 'Caps & Seals Intact', 'Price Rail Clean'],
    note: 'Conducted bi-weekly shelf quality & expiration date audit. All 32 bottles verified valid through Oct 2027 (Lot #LOT-2026-HZ19). Re-arranged bottles with earliest batch front-facing. Price tag and QR label legible.',
    tags: ['#ExpiryCheck', '#QualityAssurance', '#FIFO', '#Compliance'],
    likes: ['admin', 'staff'],
    comments: [],
  },
  {
    id: 'AUD-8917',
    type: 'REFILL',
    movementId: 'MOV-891703',
    author: {
      id: 1,
      username: 'admin',
      fullName: 'Store Manager',
      role: 'STORE_MANAGER',
      avatarBg: '#f59e0b',
    },
    createdAt: new Date(Date.now() - 1000 * 60 * 360).toISOString(), // 6 hours ago
    area: 'STORE',
    locationCode: 'PERA-R01-N-B02-C01-P01',
    locationName: 'Perishable · Round 01 · North · Fresh Chiller Table 02 · Pos P01',
    stockRoomCode: 'CR-G1-S1 (Chiller Reserve)',
    sourceLocation: 'Cold Storage CR-G1-S1 (Morning Delivery)',
    targetDestination: 'Fresh Chiller Table PERA-R01-N-B02-C01-P01',
    productSku: 'APPLE-FUJI',
    barcode: '2001049004008',
    brand: 'Fresh Orchard Select',
    productName: 'Fresh Premium Fuji Apples (Pack of 4)',
    productCategory: 'Perishable',
    productImage: 'https://images.unsplash.com/photo-1519996529931-28324d5a630e?w=600&h=450&fit=crop',
    photoProof: 'https://images.unsplash.com/photo-1519996529931-28324d5a630e?w=600&h=450&fit=crop',
    batchLot: 'LOT-2026-FJ04',
    expiryDate: '2026-10-28',
    quantityBefore: 5,
    quantityAfter: 30,
    quantityChange: 25,
    unit: 'packs',
    status: 'VERIFIED',
    proofBadge: '🍎 Fresh Produce Verified',
    reason: 'Morning Fresh Produce Replenishment (Cold Chain 4°C)',
    sopChecklist: ['Freshness & Firmness Graded', 'Display Temp Verified (4.0°C)', 'Batch Label Attached', 'FIFO Rotated'],
    note: 'Early morning refill completed. Fresh batch arrived from supplier cold van at 07:00 AM into Chiller Reserve CR-G1-S1. 25 packs placed on refrigerated display table at optimal 4°C. Excellent color and firmness.',
    tags: ['#Refill', '#FreshProduce', '#MorningShift', '#DailyRefill'],
    likes: ['staff', 'stock', 'itdev', 'designer'],
    comments: [
      {
        id: 'c-5',
        author: { username: 'staff', fullName: 'Sophea Chan', role: 'SHELF_STAFF' },
        text: 'Checked at 10 AM, customers are buying fast! Will monitor for another top-up from CR-G1-S1 around 3 PM.',
        createdAt: new Date(Date.now() - 1000 * 60 * 200).toISOString(),
      },
    ],
  },
  {
    id: 'AUD-8916',
    type: 'REFILL',
    movementId: 'MOV-891609',
    author: {
      id: 2,
      username: 'staff',
      fullName: 'Sophea Chan',
      role: 'SHELF_STAFF',
      avatarBg: '#10b981',
    },
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 22).toISOString(), // Yesterday
    area: 'STORE',
    locationCode: 'NF-R01-S-B03-C02-P02',
    locationName: 'Non-Food · Round 01 · South · Bay 03 · Tier 2 · Pos P02',
    stockRoomCode: 'R3-G2-S2 (Non-Food Rack)',
    sourceLocation: 'Stock Room R3-G2-S2',
    targetDestination: 'Store Shelf NF-R01-S-B03-C02-P02',
    productSku: 'SHAMPOO-400',
    barcode: '4902430754828',
    brand: 'Pantene Pro-V',
    productName: 'Pantene Pro-V Daily Moisture Renewal Shampoo 400ml',
    productCategory: 'Non-Food',
    productImage: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=600&h=450&fit=crop',
    photoProof: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=600&h=450&fit=crop',
    batchLot: 'LOT-2026-PT14',
    expiryDate: '2028-08-30',
    quantityBefore: 2,
    quantityAfter: 16,
    quantityChange: 14,
    unit: 'bottles',
    status: 'VERIFIED',
    proofBadge: '📸 Shelf Facing Photo Verified',
    reason: 'Evening Personal Care Shelf Replenishment',
    sopChecklist: ['FIFO Standard Rotated', 'Acrylic Dividers Aligned', 'Shelf Tray Wiped Clean', 'QR Tag Scanned'],
    note: 'Evening replenishment: Refilled +14 bottles from Stock Room R3-G2-S2. Cleaned bottom tray dust and adjusted acrylic shelf dividers for proper pump alignment.',
    tags: ['#Refill', '#PersonalCare', '#EveningRefill', '#StockRoomLinked'],
    likes: ['admin', 'stock'],
    comments: [],
  },
];

export { INITIAL_AUDIT_POSTS };

/**
 * Merges live refill/deduct records from bgs_add_product_refill_history and refill_history
 * into the social audit feed so every operational action is visible to everyone.
 */
function mergeLiveHistoryIntoPosts(basePosts = []) {
  const result = [...basePosts];
  const existingKeys = new Set();

  for (const p of result) {
    if (p.id) existingKeys.add(String(p.id));
    if (p.movementId) existingKeys.add(String(p.movementId));
    const minuteKey = p.createdAt ? p.createdAt.slice(0, 16) : '';
    existingKeys.add(`${p.locationCode || ''}_${p.productSku || ''}_${minuteKey}`);
  }

  if (typeof window === 'undefined' || !window.localStorage) {
    return result.map(enrichAuditPost);
  }

  // 1. Merge bgs_add_product_refill_history
  try {
    const bgsRaw = localStorage.getItem('bgs_add_product_refill_history');
    if (bgsRaw) {
      const bgsList = JSON.parse(bgsRaw);
      if (Array.isArray(bgsList)) {
        for (const item of bgsList) {
          const ts = item.timestamp || new Date().toISOString();
          const minuteKey = ts.slice(0, 16);
          const locCode = item.locationCode || item.targetLocation || 'GEN-01';
          const sku = item.productSku || 'SKU';
          const compositeKey = `${locCode}_${sku}_${minuteKey}`;
          if (
            (item.id && existingKeys.has(String(item.id))) ||
            (item.movementId && existingKeys.has(String(item.movementId))) ||
            existingKeys.has(compositeKey)
          ) {
            continue;
          }
          existingKeys.add(compositeKey);
          if (item.id) existingKeys.add(String(item.id));

          const isDeduct =
            item.operationType === 'DEDUCT' ||
            String(item.refillType || '').startsWith('DEDUCT') ||
            Number(item.quantity) < 0;
          const qtyChange = isDeduct ? -Math.abs(Number(item.quantity) || 1) : Math.abs(Number(item.quantity) || 1);
          const qtyBefore = Number(item.stockBefore) || 0;
          const qtyAfter = item.stockAfter !== undefined ? Number(item.stockAfter) : Math.max(0, qtyBefore + qtyChange);

          result.push({
            id: item.id || `AUD-HIST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            movementId: item.movementId || item.id,
            type: isDeduct ? 'DEDUCT' : 'REFILL',
            author: {
              id: 10,
              username: String(item.operator || 'operator').toLowerCase().replace(/\s+/g, '_'),
              fullName: item.operator || 'Stock Operator',
              role: 'STOCK_CONTROLLER',
              avatarBg: isDeduct ? '#ef4444' : '#10b981',
            },
            createdAt: ts,
            area: item.area || 'STORE',
            zone: item.zone || '',
            locationCode: locCode,
            locationName: `${item.zone || 'Store'} · ${locCode}`,
            stockRoomCode: item.sourceLocation || 'R1-G1-S1',
            sourceLocation: item.sourceLocation || 'Stock Room Reserve',
            targetDestination: item.targetLocation || locCode,
            productSku: sku,
            productName: item.productName || sku,
            productCategory: item.category || 'General',
            productImage: item.productImage || '',
            photoProof: item.photoProof || item.photo || null,
            batchLot: item.batchLot || 'LOT-STD',
            expiryDate: item.expiryDate || '',
            quantityBefore: qtyBefore,
            quantityAfter: qtyAfter,
            quantityChange: qtyChange,
            unit: item.unit || 'units',
            status: 'VERIFIED',
            proofBadge: item.photoProof ? '📸 Verified Photo Proof' : isDeduct ? '📤 Verified Stock Deduction' : '📦 Verified Shelf Refill',
            reason: item.reason || (isDeduct ? 'Stock Deduction / Issue' : 'Shelf Replenishment'),
            note: item.notes || (isDeduct ? `Deducted ${qtyChange} units from ${locCode}.` : `Refilled +${qtyChange} units at ${locCode} from ${item.sourceLocation || 'Stock Room'}.`),
            tags: isDeduct ? ['#StockDeduct', '#IssueProducts', '#AuditVerified'] : ['#Refill', '#ShelfRestock', '#AuditVerified'],
            likes: [],
            comments: [],
          });
        }
      }
    }
  } catch (e) {
    console.warn('Error syncing bgs_add_product_refill_history into social feed:', e);
  }

  return result
    .map(enrichAuditPost)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
}

/**
 * Compresses an uploaded image file via HTML5 Canvas so Base64 proof photos
 * stay lightweight (~30-55 KB instead of 3-8 MB) and never overflow localStorage quota.
 */
export function compressProofImage(file, maxDim = 720, quality = 0.65) {
  return new Promise((resolve) => {
    if (!file) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = (ev) => {
      const rawDataUrl = ev.target?.result;
      if (typeof rawDataUrl !== 'string' || typeof document === 'undefined' || typeof Image === 'undefined') {
        resolve(rawDataUrl || null);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const maxSide = Math.max(img.width || 1, img.height || 1);
          const scale = Math.min(1, maxDim / maxSide);
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          let compressed = canvas.toDataURL('image/jpeg', quality);
          if (compressed.length > 65000) {
            compressed = canvas.toDataURL('image/jpeg', 0.48);
          }
          resolve(compressed);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Evicts oversized auto-backup snapshots in localStorage to reclaim storage quota.
 */
function freeRedundantStorageQuota() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem('bgs_auto_backup_latest_snapshot');
    const latestBackup = localStorage.getItem('bgs_auto_backup_latest');
    if (latestBackup && latestBackup.length > 50000) {
      try {
        const parsed = JSON.parse(latestBackup);
        if (parsed?.backupMetadata) {
          localStorage.setItem(
            'bgs_auto_backup_latest',
            JSON.stringify({ backupMetadata: parsed.backupMetadata, lightweight: true })
          );
        } else {
          localStorage.removeItem('bgs_auto_backup_latest');
        }
      } catch {
        localStorage.removeItem('bgs_auto_backup_latest');
      }
    }
  } catch {}
}

/**
 * Compacts a list of refill/deduct history records or audit posts so duplicate Base64 strings
 * aren't stored twice on the same record, and trims inline Base64 on older entries if needed.
 */
function compactRecordsForStorage(records = [], maxItems = 60, maxInlinePhotos = 20) {
  if (!Array.isArray(records)) return [];
  let inlinePhotoCount = 0;
  return records.slice(0, maxItems).map((item) => {
    if (!item || typeof item !== 'object') return item;
    const copy = { ...item };
    const isPhotoDataUrl = typeof copy.photoProof === 'string' && copy.photoProof.startsWith('data:image/');
    const isProdImgDataUrl = typeof copy.productImage === 'string' && copy.productImage.startsWith('data:image/');

    if (isPhotoDataUrl || isProdImgDataUrl) {
      inlinePhotoCount += 1;
      if (inlinePhotoCount > maxInlinePhotos) {
        if (isPhotoDataUrl) copy.photoProof = null;
        if (isProdImgDataUrl) copy.productImage = '';
      } else if (isPhotoDataUrl && copy.productImage === copy.photoProof) {
        // Avoid storing two copies of the exact same Base64 string in JSON
        copy.productImage = '';
      }
    }
    return copy;
  });
}

/**
 * Safely saves `bgs_add_product_refill_history` to localStorage with multi-stage
 * QuotaExceededError recovery so refill/deduct/assign operations never crash.
 */
export function safeSaveRefillHistory(records = []) {
  if (typeof window === 'undefined' || !window.localStorage) return records;
  freeRedundantStorageQuota();

  const tryWrite = (maxItems, maxPhotos) => {
    const compacted = compactRecordsForStorage(records, maxItems, maxPhotos);
    localStorage.setItem('bgs_add_product_refill_history', JSON.stringify(compacted));
    return compacted;
  };

  try {
    return tryWrite(60, 20);
  } catch {
    try {
      // Also compact existing audit posts in storage to free space
      const rawAudit = localStorage.getItem(AUDIT_STORAGE_KEY);
      if (rawAudit) {
        const parsedAudit = JSON.parse(rawAudit);
        if (Array.isArray(parsedAudit)) {
          localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(compactRecordsForStorage(parsedAudit, 40, 10)));
        }
      }
    } catch {}

    try {
      return tryWrite(35, 8);
    } catch {
      try {
        return tryWrite(20, 2);
      } catch {
        try {
          return tryWrite(10, 0);
        } catch (finalErr) {
          console.warn('Unable to persist refill history to localStorage due to browser quota:', finalErr);
          return records;
        }
      }
    }
  }
}

export function getAuditPosts() {
  try {
    freeRedundantStorageQuota();
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    const explicitlyCleared = localStorage.getItem(AUDIT_CLEARED_FLAG_KEY) === 'true';

    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // If an earlier purge set it to [], restore INITIAL_AUDIT_POSTS unless user explicitly cleared feed
        if (parsed.length === 0 && !explicitlyCleared) {
          localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(INITIAL_AUDIT_POSTS));
          return mergeLiveHistoryIntoPosts(INITIAL_AUDIT_POSTS);
        }
        return mergeLiveHistoryIntoPosts(parsed);
      }
    }
    // First time setup: initialize with sample posts so feed isn't blank
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(INITIAL_AUDIT_POSTS));
    return mergeLiveHistoryIntoPosts(INITIAL_AUDIT_POSTS);
  } catch (err) {
    console.error('Failed to load audit posts:', err);
    return (INITIAL_AUDIT_POSTS || []).map(enrichAuditPost);
  }
}

/**
 * Saves posts to localStorage with QuotaExceededError recovery and dispatches window event
 */
function saveAuditPosts(posts) {
  const enriched = (posts || []).map(enrichAuditPost);
  try {
    freeRedundantStorageQuota();
    const compacted = compactRecordsForStorage(enriched, 60, 20);
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(compacted));
  } catch {
    try {
      const tighter = compactRecordsForStorage(enriched, 35, 8);
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(tighter));
    } catch {
      try {
        const minimal = compactRecordsForStorage(enriched, 20, 1);
        localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(minimal));
      } catch (err) {
        console.warn('Failed to save audit posts to localStorage:', err);
      }
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('store_audit_updated', { detail: { posts: enriched } }));
  }
}

/**
 * Creates and posts a new audit report with deduplication check
 */
export function createAuditPost(data, currentUser) {
  const posts = getAuditPosts();

  // Deduplication: Check if identical post was just created (within last 2 seconds)
  const now = Date.now();
  const recentDuplicate = posts.find((p) => {
    const timeDiff = now - new Date(p.createdAt).getTime();
    return (
      timeDiff < 2000 &&
      p.locationCode === data.locationCode &&
      p.productSku === data.productSku &&
      p.type === (data.type || 'REFILL') &&
      Math.abs(p.quantityChange - ((Number(data.quantityAfter) || 0) - (Number(data.quantityBefore) || 0))) < 0.01
    );
  });

  if (recentDuplicate) {
    console.warn('Duplicate audit post prevented:', recentDuplicate.id);
    return recentDuplicate;
  }

  const nextId = `AUD-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const roleColors = {
    STORE_MANAGER: '#f59e0b',
    SHELF_STAFF: '#10b981',
    STOCK_CONTROLLER: '#3b82f6',
    IT_DEV: '#8b5cf6',
    DESIGNER: '#ec4899',
  };

  const authorObj = data.author || currentUser || {};
  const authorRole = authorObj.role || currentUser?.role || 'SHELF_STAFF';

  const qtyBefore = Number(data.quantityBefore) || 0;
  const qtyAfter = Number(data.quantityAfter) || 0;
  const explicitChange = data.quantityChange !== undefined ? Number(data.quantityChange) : (qtyAfter - qtyBefore);

  const isDeduction =
    data.type === 'DEDUCT' ||
    (data.note && data.note.includes('[Deduction/Issue:')) ||
    (Array.isArray(data.tags) && (data.tags.includes('#StockDeduct') || data.tags.includes('#InventoryReduction'))) ||
    Number(data.quantityChange) < 0;

  const change = isDeduction ? -Math.abs(explicitChange || 1) : explicitChange;
  const createdAt = new Date().toISOString();

  const rawPost = {
    id: nextId,
    movementId: data.movementId || `MOV-${Date.now().toString().slice(-6)}`,
    type: isDeduction ? 'DEDUCT' : (data.type || 'REFILL'),
    author: {
      id: authorObj.id || currentUser?.id || Date.now(),
      username: authorObj.username || currentUser?.username || 'staff',
      fullName: authorObj.fullName || currentUser?.fullName || currentUser?.username || 'Staff Member',
      role: authorRole,
      avatarBg: roleColors[authorRole] || '#10b981',
    },
    createdAt,
    area: data.area || 'STORE',
    zone: data.zone || '',
    aisle: data.aisle || '',
    side: data.side || '',
    bay: data.bay || '',
    shelf: data.shelf || '',
    position: data.position || '',
    locationCode: data.locationCode || 'GEN-01',
    locationName: data.locationName || `Location ${data.locationCode || ''}`,
    stockRoomCode: data.stockRoomCode || '',
    sourceLocation: data.sourceLocation || '',
    targetDestination: data.targetDestination || '',
    reason: data.reason || '',
    batchLot: data.batchLot || '',
    expiryDate: data.expiryDate || '',
    poNumber: data.poNumber || '',
    supplierName: data.supplierName || '',
    productSku: data.productSku || '',
    barcode: data.barcode || '',
    brand: data.brand || '',
    productName: data.productName || 'General Product',
    productCategory: data.productCategory || 'Store Item',
    productImage: data.productImage || data.photoProof || '',
    photoProof: data.photoProof || null,
    quantityBefore: qtyBefore,
    quantityAfter: qtyAfter,
    quantityChange: change,
    unit: data.unit || 'units',
    status: data.status || 'VERIFIED',
    proofBadge:
      data.proofBadge ||
      (isDeduction
        ? '📤 Verified Stock Deduction'
        : data.type === 'REFILL'
        ? '📦 Refill Confirmed'
        : ' Count Verified'),
    sopChecklist: data.sopChecklist || [],
    shift: data.shift || resolveShiftFromTimestamp(createdAt),
    branchName: data.branchName || "B'Groceries Main Store (BG01)",
    note: data.note || '',
    tags:
      Array.isArray(data.tags) && data.tags.length > 0
        ? data.tags
        : [isDeduction ? '#StockDeduct' : `#${data.type || 'Refill'}`, '#InternalAudit'],
    likes: [],
    comments: [],
  };

  const newPost = enrichAuditPost(rawPost);
  localStorage.removeItem(AUDIT_CLEARED_FLAG_KEY);
  const updated = [newPost, ...posts];
  saveAuditPosts(updated);
  return newPost;
}

/**
 * Toggles like on an audit post by username
 */
export function toggleLikeAuditPost(postId, username) {
  if (!username) return;
  const posts = getAuditPosts();
  const updated = posts.map((p) => {
    if (p.id === postId) {
      const likes = Array.isArray(p.likes) ? [...p.likes] : [];
      const index = likes.indexOf(username);
      if (index >= 0) {
        likes.splice(index, 1);
      } else {
        likes.push(username);
      }
      return { ...p, likes };
    }
    return p;
  });
  saveAuditPosts(updated);
}

/**
 * Adds comment to an audit post
 */
export function unmarkAuditPostAsRead(postId, posts = null) {
  if (!postId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const seenSet = getSeenAuditPostIds(posts);
    const idStr = String(postId);
    if (seenSet.has(idStr)) {
      seenSet.delete(idStr);
      localStorage.setItem(AUDIT_SEEN_STORAGE_KEY, JSON.stringify([...seenSet]));
      window.dispatchEvent(new CustomEvent('store_audit_seen_updated'));
    }
  } catch (err) {
    console.warn('Failed to unmark audit post as read:', err);
  }
}

export function addCommentToAuditPost(postId, text, currentUser) {
  if (!text || !text.trim()) return null;
  const posts = getAuditPosts();
  const commentId = `c-${Date.now()}`;
  const newComment = {
    id: commentId,
    author: {
      username: currentUser?.username || 'user',
      fullName: currentUser?.fullName || currentUser?.username || 'Staff',
      role: currentUser?.role || 'SHELF_STAFF',
    },
    text: text.trim(),
    createdAt: new Date().toISOString(),
  };

  const updated = posts.map((p) => {
    if (p.id === postId) {
      return {
        ...p,
        comments: [...(p.comments || []), newComment],
      };
    }
    return p;
  });

  unmarkAuditPostAsRead(postId, updated);
  saveAuditPosts(updated);
  return newComment;
}

/**
 * Deletes an audit post by ID
 */
export function deleteAuditPost(postId) {
  const posts = getAuditPosts();
  const updated = posts.filter((p) => p.id !== postId);
  saveAuditPosts(updated);
}

/**
 * Updates post status (e.g. mark VERIFIED or FLAGGED) and appends an audit comment
 */
export function updatePostStatus(postId, newStatus, currentUser = null, reason = '') {
  const posts = getAuditPosts();
  const updated = posts.map((p) => {
    if (p.id === postId) {
      const updatedPost = {
        ...p,
        status: newStatus,
        verifiedBy:
          newStatus === 'VERIFIED'
            ? `${currentUser?.fullName || currentUser?.username || 'Supervisor'} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
            : p.verifiedBy,
      };
      if (currentUser) {
        const commentId = `c-status-${Date.now()}`;
        const defaultText =
          newStatus === 'VERIFIED'
            ? `✅ Status marked as Verified by ${currentUser.fullName || currentUser.username}.`
            : newStatus === 'FLAGGED'
            ? `⚠️ Flagged for supervisor review by ${currentUser.fullName || currentUser.username}.`
            : `⏳ Status changed to Pending Review by ${currentUser.fullName || currentUser.username}.`;

        const newComment = {
          id: commentId,
          author: {
            username: currentUser.username || 'user',
            fullName: currentUser.fullName || currentUser.username || 'Staff',
            role: currentUser.role || 'STORE_MANAGER',
          },
          text: reason ? `${defaultText} (${reason})` : defaultText,
          createdAt: new Date().toISOString(),
          isSystem: true,
        };
        updatedPost.comments = [...(p.comments || []), newComment];
      }
      return updatedPost;
    }
    return p;
  });
  unmarkAuditPostAsRead(postId, updated);
  saveAuditPosts(updated);
}

export function resetAuditData(toSample = true) {
  if (toSample) {
    localStorage.removeItem(AUDIT_CLEARED_FLAG_KEY);
    localStorage.removeItem(AUDIT_SEEN_STORAGE_KEY);
  } else {
    localStorage.setItem(AUDIT_CLEARED_FLAG_KEY, 'true');
    localStorage.setItem(AUDIT_SEEN_STORAGE_KEY, JSON.stringify([]));
  }
  const target = toSample ? INITIAL_AUDIT_POSTS.map(enrichAuditPost) : [];
  saveAuditPosts(target);
  window.dispatchEvent(new CustomEvent('store_audit_seen_updated'));
  return target;
}

const AUDIT_SEEN_STORAGE_KEY = 'store_mapping_audit_seen_ids_v1';

function isDeductionPost(p) {
  if (!p) return false;
  if (p.type === 'DEDUCT' || p.operationType === 'DEDUCT') return true;
  if (String(p.refillType || '').startsWith('DEDUCT')) return true;
  if (Number(p.quantityChange) < 0) return true;
  if (p.note && p.note.includes('[Deduction/Issue:')) return true;
  if (p.notes && p.notes.includes('[Deduction/Issue:')) return true;
  if (Array.isArray(p.tags) && (p.tags.includes('#StockDeduct') || p.tags.includes('#InventoryReduction'))) return true;
  return false;
}

export function getSeenAuditPostIds(posts = null) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return new Set();
  }
  try {
    const raw = localStorage.getItem(AUDIT_SEEN_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(String));
      }
    }
    const list = posts || getAuditPosts();
    // On first initialization, leave the 3 most recent posts unread so new activity is immediately visible
    const initialSeen = list.slice(3).map((p) => String(p.id)).filter(Boolean);
    localStorage.setItem(AUDIT_SEEN_STORAGE_KEY, JSON.stringify(initialSeen));
    return new Set(initialSeen);
  } catch {
    return new Set();
  }
}

export function getUnreadAuditInfo(posts = null) {
  const list = posts || getAuditPosts();
  const seenSet = getSeenAuditPostIds(list);
  const unreadPosts = list.filter((p) => p && p.id && !seenSet.has(String(p.id)));
  const unreadIds = new Set(unreadPosts.map((p) => String(p.id)));

  const byType = {
    ALL: unreadPosts.length,
    REFILL: unreadPosts.filter((p) => p.type === 'REFILL' && !isDeductionPost(p)).length,
    DEDUCT: unreadPosts.filter((p) => isDeductionPost(p)).length,
    STOCK_AUDIT: unreadPosts.filter((p) => p.type === 'STOCK_AUDIT').length,
    DISCREPANCY: unreadPosts.filter((p) => p.type === 'DISCREPANCY').length,
    RELOCATION: unreadPosts.filter((p) => p.type === 'RELOCATION').length,
    EXPIRY_CHECK: unreadPosts.filter((p) => p.type === 'EXPIRY_CHECK').length,
    ATTENTION: unreadPosts.filter(
      (p) => p.status === 'FLAGGED' || p.status === 'PENDING_REVIEW' || p.type === 'DISCREPANCY'
    ).length,
  };

  return {
    count: unreadPosts.length,
    unreadIds,
    unreadPosts,
    byType,
  };
}

export function markAuditPostAsRead(postId, posts = null) {
  if (!postId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const seenSet = getSeenAuditPostIds(posts);
    const idStr = String(postId);
    if (!seenSet.has(idStr)) {
      seenSet.add(idStr);
      localStorage.setItem(AUDIT_SEEN_STORAGE_KEY, JSON.stringify([...seenSet]));
      window.dispatchEvent(new CustomEvent('store_audit_seen_updated'));
    }
  } catch (err) {
    console.warn('Failed to mark audit post as read:', err);
  }
}

export function markAllAuditPostsAsRead(posts = null) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const list = posts || getAuditPosts();
    const seenSet = getSeenAuditPostIds(list);
    for (const p of list) {
      if (p && p.id) seenSet.add(String(p.id));
    }
    localStorage.setItem(AUDIT_SEEN_STORAGE_KEY, JSON.stringify([...seenSet]));
    window.dispatchEvent(new CustomEvent('store_audit_seen_updated'));
  } catch (err) {
    console.warn('Failed to mark all audit posts as read:', err);
  }
}

/**
 * Computes live operational metrics from audit posts and replenishment logs
 */
export function getAuditMetrics(posts = null) {
  const list = posts || getAuditPosts();
  const now = new Date();
  const isToday = (dStr) => {
    if (!dStr) return false;
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return false;
    return (
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  };

  const isDeductionItem = (p) => {
    if (!p) return false;
    if (p.type === 'DEDUCT' || p.operationType === 'DEDUCT') return true;
    if (String(p.refillType || '').startsWith('DEDUCT')) return true;
    if (Number(p.quantityChange) < 0) return true;
    if (p.note && p.note.includes('[Deduction/Issue:')) return true;
    if (p.notes && p.notes.includes('[Deduction/Issue:')) return true;
    if (Array.isArray(p.tags) && (p.tags.includes('#StockDeduct') || p.tags.includes('#InventoryReduction'))) return true;
    return false;
  };

  let totalAudits = 0;
  let totalDiscrepancies = 0;
  let todayPostsCount = 0;

  const todayRefills = [];
  const seenRefillKeys = new Set();

  for (const p of list) {
    const isPostToday = isToday(p.createdAt);
    if (isPostToday) {
      todayPostsCount++;
      if ((p.type === 'REFILL' || p.type === 'MAPPING') && !isDeductionItem(p)) {
        const qty = Math.abs(Number(p.quantityChange || (p.quantityAfter - p.quantityBefore) || p.quantity || 0));
        if (qty > 0) {
          const hourMin = p.createdAt ? `${new Date(p.createdAt).getHours()}:${new Date(p.createdAt).getMinutes()}` : '0';
          const key = `${p.locationCode || ''}_${p.productSku || ''}_${qty}_${hourMin}`;
          if (!seenRefillKeys.has(key)) {
            seenRefillKeys.add(key);
            todayRefills.push({ id: p.id, quantity: qty, unit: p.unit || 'units' });
          }
        }
      }
    }

    if (p.type === 'STOCK_AUDIT' || p.type === 'EXPIRY_CHECK') totalAudits++;
    if (p.type === 'DISCREPANCY' || p.status === 'FLAGGED' || isDeductionItem(p)) totalDiscrepancies++;
  }

  const unitsReplenishedToday = todayRefills.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
  const todayRefillsCount = todayRefills.length;
  const totalRefills = todayRefillsCount > 0 ? todayRefillsCount : list.filter((p) => p.type === 'REFILL' && !isDeductionItem(p)).length;

  const contributorMap = {};
  for (const p of list) {
    const authorName = p.author?.fullName || p.author?.username || 'Unknown';
    if (!contributorMap[authorName]) {
      contributorMap[authorName] = {
        name: authorName,
        username: p.author?.username,
        role: p.author?.role,
        avatarBg: p.author?.avatarBg || '#10b981',
        refills: 0,
        audits: 0,
        points: 0,
      };
    }
    if (p.type === 'REFILL' && !isDeductionItem(p)) {
      contributorMap[authorName].refills++;
      contributorMap[authorName].points += 15;
    } else {
      contributorMap[authorName].audits++;
      contributorMap[authorName].points += 10;
    }
    contributorMap[authorName].points += (p.likes?.length || 0) * 2;
  }

  const leaderboard = Object.values(contributorMap).sort((a, b) => b.points - a.points);

  return {
    totalPosts: list.length,
    todayPostsCount,
    todayRefillsCount,
    totalRefills,
    totalAudits,
    totalDiscrepancies,
    unitsReplenishedToday,
    leaderboard,
  };
}

/**
 * Exports audit activity report to structured Excel (.xlsx) file
 */
export function exportAuditFeedToExcel(posts = null) {
  const list = (posts || getAuditPosts()).map(enrichAuditPost);

  const formattedRows = list.map((p) => {
    return {
      'Audit ID': p.id,
      'Movement ID': p.movementId || '—',
      'Date & Time': new Date(p.createdAt).toLocaleString('en-GB'),
      'Shift': p.shift || '—',
      'Activity Type': p.type,
      'Staff Member': p.author?.fullName || p.author?.username,
      'Staff Role': p.author?.role,
      'Area': p.area || 'STORE',
      'Location Code': p.locationCode,
      'Zone / Dept': p.zone || '—',
      'Aisle / Round': p.aisle || '—',
      'Bay / Gondola': p.bay || '—',
      'Shelf / Level': p.shelf || '—',
      'Position': p.position || '—',
      'Linked Stock Room': p.stockRoomCode || '—',
      'Product SKU': p.productSku,
      'Barcode': p.barcode || '—',
      'Product Name': p.productName,
      'Category': p.productCategory || '—',
      'Batch / Lot': p.batchLot || '—',
      'Expiry Date': p.expiryDate || '—',
      'Before Qty': p.quantityBefore,
      'Qty Change': p.quantityChange,
      'After Qty': p.quantityAfter,
      'Unit of Measure': p.unit,
      'Verification Status': p.status,
      'Proof Badge': p.proofBadge || '—',
      'SOP Checklist': Array.isArray(p.sopChecklist) ? p.sopChecklist.join(' | ') : '—',
      'Auditor Notes': p.note,
      'Tags': Array.isArray(p.tags) ? p.tags.join(', ') : '',
      'Likes Count': (p.likes || []).length,
      'Comments Count': (p.comments || []).length,
    };
  });

  const exportDate = new Date().toISOString().slice(0, 10);
  const filename = `BGroceries-Audit-Refill-Report-${exportDate}.xlsx`;

  exportStyledExcel(
    formattedRows,
    [
      { label: 'Audit ID', key: 'Audit ID' },
      { label: 'Movement ID', key: 'Movement ID' },
      { label: 'Date & Time', key: 'Date & Time' },
      { label: 'Shift', key: 'Shift' },
      { label: 'Activity Type', key: 'Activity Type' },
      { label: 'Staff Member', key: 'Staff Member' },
      { label: 'Staff Role', key: 'Staff Role' },
      { label: 'Area', key: 'Area' },
      { label: 'Location Code', key: 'Location Code' },
      { label: 'Zone / Dept', key: 'Zone / Dept' },
      { label: 'Aisle / Round', key: 'Aisle / Round' },
      { label: 'Bay / Gondola', key: 'Bay / Gondola' },
      { label: 'Shelf / Level', key: 'Shelf / Level' },
      { label: 'Position', key: 'Position' },
      { label: 'Linked Stock Room', key: 'Linked Stock Room' },
      { label: 'Product SKU', key: 'Product SKU' },
      { label: 'Barcode', key: 'Barcode' },
      { label: 'Product Name', key: 'Product Name' },
      { label: 'Category', key: 'Category' },
      { label: 'Batch / Lot', key: 'Batch / Lot' },
      { label: 'Expiry Date', key: 'Expiry Date' },
      { label: 'Before Qty', key: 'Before Qty' },
      { label: 'Qty Change', key: 'Qty Change' },
      { label: 'After Qty', key: 'After Qty' },
      { label: 'Unit', key: 'Unit of Measure' },
      { label: 'Status', key: 'Verification Status' },
      { label: 'Proof Badge', key: 'Proof Badge' },
      { label: 'SOP Checklist', key: 'SOP Checklist' },
      { label: 'Notes', key: 'Auditor Notes' },
      { label: 'Tags', key: 'Tags' },
      { label: 'Likes', key: 'Likes Count' },
      { label: 'Comments', key: 'Comments Count' },
    ],
    filename,
    "B'Groceries Internal Store Audit & Refill Report",
    'Audit Activities',
    {
      companyName: "B'Groceries Store Operations",
      documentType: 'Internal Audit & Refill Trail',
    }
  );
}
