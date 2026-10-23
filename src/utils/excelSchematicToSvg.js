import { readImportWorkbook } from './excelImport';
import * as XLSX from 'xlsx';
import { CATEGORY_METADATA, parseSheetData } from './planogramData.js';

/**
 * Escapes characters for safe inclusion in SVG XML attributes and text nodes.
 */
function escapeXml(unsafe) {
  if (unsafe == null) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const ZONE_PALETTE = [
  { fill: '#f0fdf4', stroke: '#16a34a', text: '#15803d', badge: '#22c55e' }, // Green
  { fill: '#eff6ff', stroke: '#2563eb', text: '#1d4ed8', badge: '#3b82f6' }, // Blue
  { fill: '#fefce8', stroke: '#ca8a04', text: '#a16207', badge: '#eab308' }, // Yellow/Amber
  { fill: '#faf5ff', stroke: '#9333ea', text: '#7e22ce', badge: '#a855f7' }, // Purple
  { fill: '#fff1f2', stroke: '#e11d48', text: '#be123c', badge: '#f43f5e' }, // Rose
  { fill: '#f0fdfa', stroke: '#0d9488', text: '#0f766e', badge: '#14b8a6' }, // Teal
  { fill: '#fff7ed', stroke: '#ea580c', text: '#c2410c', badge: '#f97316' }, // Orange
  { fill: '#ecfeff', stroke: '#0891b2', text: '#0e7490', badge: '#06b6d4' }, // Cyan
];

/**
 * Inspects all sheets/pages in an uploaded Excel file for schematic mapping.
 * Returns sheet metadata, row/col counts, detected location slots, and previews.
 */
export function inspectExcelWorkbookForSchematics(buffer) {
  const wb = readImportWorkbook(buffer);
  const sheetNames = wb.SheetNames || [];
  const sheets = [];

  let totalLocations = 0;
  let maxLocations = -1;
  let defaultSheetIndex = 0;

  sheetNames.forEach((name, idx) => {
    const ws = wb.Sheets[name];
    if (!ws) return;

    // Raw 2D grid
    const rawGrid = XLSX.utils.sheet_to_json(ws, { header: 1 }) || [];
    const rowCount = rawGrid.length;
    let colCount = 0;
    for (let r = 0; r < Math.min(rawGrid.length, 25); r++) {
      if (Array.isArray(rawGrid[r])) {
        colCount = Math.max(colCount, rawGrid[r].length);
      }
    }

    // Parsed retail location codes
    const parsed = parseSheetData(ws, name);
    const validLocations = parsed.items ? parsed.items.length : 0;
    const storeCount = parsed.items ? parsed.items.filter((i) => i.area === 'STORE').length : 0;
    const stockRoomCount = parsed.items ? parsed.items.filter((i) => i.area === 'STOCK_ROOM').length : 0;
    const categoriesCount = parsed.items ? new Set(parsed.items.map((i) => i.categoryDesc || i.categoryEn)).size : 0;
    const departmentsCount = parsed.items ? new Set(parsed.items.map((i) => i.zone)).size : 0;

    totalLocations += validLocations;
    if (validLocations > maxLocations) {
      maxLocations = validLocations;
      defaultSheetIndex = idx;
    }

    // Top preview rows (up to 5 rows, clean strings)
    const previewRows = rawGrid.slice(0, 6).map((row) => {
      if (!Array.isArray(row)) return [];
      return row.slice(0, 10).map((c) => (c == null ? '' : String(c).trim()));
    });

    sheets.push({
      name,
      index: idx,
      rowCount,
      colCount,
      validLocations,
      storeCount,
      stockRoomCount,
      categoriesCount,
      departmentsCount,
      previewRows,
      items: parsed.items || [],
      rawGrid,
      hasLocations: validLocations > 0,
    });
  });

  return {
    sheetNames,
    sheets,
    totalLocations,
    defaultSheetIndex: defaultSheetIndex >= 0 ? defaultSheetIndex : 0,
  };
}

/**
 * Generates a clean, crisp, high-resolution vector SVG store layout blueprint
 * directly from parsed retail locations or Excel worksheet grid.
 *
 * Also computes percentage (x, y) coordinates for automatic pin scoping and zone boxes.
 */
export function generateFloorPlanSvgFromExcel(items = [], rawGrid = [], sheetName = 'Sheet1', fileName = '') {
  const WIDTH = 1400;
  const HEIGHT = 920;

  const pinPlacements = [];
  const zonePlacements = [];

  // If we have parsed location items, build an architectural store schematic layout
  if (Array.isArray(items) && items.length > 0) {
    // Group items by Zone/Department
    const zoneMap = new Map();
    items.forEach((item) => {
      const zKey = item.zone || (item.area === 'STOCK_ROOM' ? 'SR-WAREHOUSE' : 'GRC');
      if (!zoneMap.has(zKey)) {
        zoneMap.set(zKey, []);
      }
      zoneMap.get(zKey).push(item);
    });

    const zoneKeys = Array.from(zoneMap.keys());
    const zoneCount = zoneKeys.length;

    // Calculate grid columns and rows for zones inside the store
    // Max 3 columns across to keep aisles spacious and readable
    const numCols = zoneCount <= 2 ? zoneCount : zoneCount <= 6 ? 3 : 4;
    const numRows = Math.ceil(zoneCount / numCols);

    const storeLeft = 60;
    const storeTop = 110;
    const storeWidth = WIDTH - 120;
    const storeHeight = HEIGHT - 200;

    const colWidth = (storeWidth - (numCols - 1) * 20) / numCols;
    const rowHeight = (storeHeight - (numRows - 1) * 20) / numRows;

    let svgZonesXml = '';

    zoneKeys.forEach((zKey, zIdx) => {
      const zItems = zoneMap.get(zKey);
      const col = zIdx % numCols;
      const row = Math.floor(zIdx / numCols);

      const zx = storeLeft + col * (colWidth + 20);
      const zy = storeTop + row * (rowHeight + 20);
      const zw = colWidth;
      const zh = rowHeight;

      // Color theme
      const meta = CATEGORY_METADATA[zKey] || {};
      const palette = ZONE_PALETTE[zIdx % ZONE_PALETTE.length];
      const zFill = meta.bg || palette.fill;
      const zStroke = meta.color || palette.stroke;
      const zText = palette.text;
      const zIcon = meta.icon || (zKey.startsWith('SR') ? '📦' : '🏷️');
      const zNameEn = meta.nameEn || zItems[0]?.zoneName || zKey;
      const zNameKm = meta.nameKm || zItems[0]?.zoneNameKm || '';

      // Register zone placement for FloorPlanScoping area boxes (percentages)
      zonePlacements.push({
        id: `area-${zKey.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        label: `${zIcon} ${zKey} - ${zNameEn}`,
        x: Number(((zx / WIDTH) * 100).toFixed(2)),
        y: Number(((zy / HEIGHT) * 100).toFixed(2)),
        width: Number(((zw / WIDTH) * 100).toFixed(2)),
        height: Number(((zh / HEIGHT) * 100).toFixed(2)),
        color: zStroke,
      });

      // Group zone items by aisle/round
      const aisleMap = new Map();
      zItems.forEach((it) => {
        const aKey = it.round || 'R01';
        if (!aisleMap.has(aKey)) aisleMap.set(aKey, []);
        aisleMap.get(aKey).push(it);
      });

      const aisleKeys = Array.from(aisleMap.keys());
      const maxAisles = Math.min(aisleKeys.length, 6);
      const aisleWidth = (zw - 24 - (maxAisles - 1) * 10) / Math.max(1, maxAisles);

      let aislesXml = '';

      aisleKeys.slice(0, 6).forEach((aKey, aIdx) => {
        const aItems = aisleMap.get(aKey);
        const ax = zx + 12 + aIdx * (aisleWidth + 10);
        const ay = zy + 50;
        const aw = aisleWidth;
        const ah = zh - 62;

        // Group aisle items by block/bay
        const blockMap = new Map();
        aItems.forEach((it) => {
          const bKey = it.block || 'B01';
          if (!blockMap.has(bKey)) blockMap.set(bKey, []);
          blockMap.get(bKey).push(it);
        });

        const blockKeys = Array.from(blockMap.keys());
        const bayHeight = (ah - 28 - (blockKeys.length - 1) * 6) / Math.max(1, Math.min(blockKeys.length, 5));

        let baysXml = '';
        blockKeys.slice(0, 5).forEach((bKey, bIdx) => {
          const bItems = blockMap.get(bKey);
          const bx = ax + 6;
          const by = ay + 24 + bIdx * (bayHeight + 6);
          const bw = aw - 12;
          const bh = bayHeight;

          // Compute pin placement coordinate for the center of this bay
          const pinX = ((bx + bw / 2) / WIDTH) * 100;
          const pinY = ((by + bh / 2) / HEIGHT) * 100;

          // Place pins for every location item in this bay
          bItems.forEach((it, itIdx) => {
            const blockId = `block-${it.code.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
            // Spread multiple pins slightly inside the bay so they don't perfectly overlap
            const jitterX = (itIdx % 3 - 1) * 1.0;
            const jitterY = (Math.floor(itIdx / 3) % 2 - 0.5) * 1.0;

            pinPlacements.push({
              id: `pin-${it.code}`,
              storeBlockId: blockId,
              x: Number(Math.max(2, Math.min(98, pinX + jitterX)).toFixed(2)),
              y: Number(Math.max(2, Math.min(98, pinY + jitterY)).toFixed(2)),
              label: it.code,
              code: it.code,
              zone: zKey,
              round: aKey,
              block: bKey,
              cell: it.cell,
              position: it.position,
              categoryDesc: it.categoryDesc,
              categoryEn: it.categoryEn,
              area: it.area,
            });
          });

          const primaryCode = bItems[0]?.code || `${zKey}-${aKey}-${bKey}`;
          const primaryCat = bItems[0]?.categoryEn || bItems[0]?.categoryDesc || '';

          baysXml += `
            <g id="bay-${escapeXml(primaryCode)}">
              <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#ffffff" stroke="${zStroke}" stroke-width="1" rx="4" opacity="0.95"/>
              <text x="${bx + bw / 2}" y="${by + bh / 2 - 2}" font-family="monospace" font-size="${Math.min(9, Math.max(7, bw / 10))}" font-weight="700" fill="#0f172a" text-anchor="middle">
                ${escapeXml(bKey)} (${bItems.length} slots)
              </text>
              ${primaryCat ? `
                <text x="${bx + bw / 2}" y="${by + bh / 2 + 10}" font-family="system-ui, sans-serif" font-size="${Math.min(8, Math.max(6, bw / 12))}" font-weight="500" fill="#64748b" text-anchor="middle">
                  ${escapeXml(primaryCat.slice(0, 18))}
                </text>
              ` : ''}
            </g>
          `;
        });

        aislesXml += `
          <g id="aisle-${escapeXml(zKey)}-${escapeXml(aKey)}">
            <rect x="${ax}" y="${ay}" width="${aw}" height="${ah}" fill="#ffffff" stroke="${zStroke}" stroke-width="1.5" stroke-dasharray="3,3" rx="6" opacity="0.9"/>
            <rect x="${ax}" y="${ay}" width="${aw}" height="20" fill="${zStroke}" rx="5"/>
            <text x="${ax + aw / 2}" y="${ay + 14}" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#ffffff" text-anchor="middle">
              ${escapeXml(aKey.startsWith('R') ? `Aisle ${aKey}` : aKey)}
            </text>
            ${baysXml}
          </g>
        `;
      });

      svgZonesXml += `
        <g id="zone-${escapeXml(zKey)}" filter="url(#card-shadow)">
          <!-- Zone Container Box -->
          <rect x="${zx}" y="${zy}" width="${zw}" height="${zh}" fill="${zFill}" stroke="${zStroke}" stroke-width="2" rx="10"/>

          <!-- Zone Title Header Banner -->
          <rect x="${zx}" y="${zy}" width="${zw}" height="38" fill="${zStroke}" rx="9"/>
          <text x="${zx + 14}" y="${zy + 24}" font-family="'Montserrat', system-ui, sans-serif" font-size="13" font-weight="800" fill="#ffffff">
            ${escapeXml(zIcon)} ${escapeXml(zKey)} — ${escapeXml(zNameEn)}
          </text>
          <text x="${zx + zw - 14}" y="${zy + 24}" font-family="monospace" font-size="11" font-weight="700" fill="#ffffff" text-anchor="end">
            ${zItems.length} locations
          </text>

          <!-- Aisle Shelving Fixtures -->
          ${aislesXml}
        </g>
      `;
    });

    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <pattern id="store-grid" width="30" height="30" patternUnits="userSpaceOnUse">
      <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#e2e8f0" stroke-width="0.8"/>
    </pattern>
    <filter id="card-shadow" x="-2%" y="-2%" width="104%" height="104%">
      <feDropShadow dx="1" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.08"/>
    </filter>
  </defs>

  <!-- Store Blueprint Floor Base -->
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#f8fafc"/>
  <rect x="25" y="25" width="${WIDTH - 50}" height="${HEIGHT - 50}" fill="#ffffff" stroke="#94a3b8" stroke-width="3" rx="16"/>
  <rect x="25" y="25" width="${WIDTH - 50}" height="${HEIGHT - 50}" fill="url(#store-grid)" opacity="0.6"/>

  <!-- Top Wall: Warehouse / Stock Room Access Portal -->
  <g id="warehouse-portal">
    <rect x="${WIDTH / 2 - 160}" y="20" width="320" height="14" fill="#1e293b" rx="4"/>
    <text x="${WIDTH / 2}" y="16" font-family="'Montserrat', system-ui, sans-serif" font-size="10" font-weight="800" fill="#475569" text-anchor="middle" letter-spacing="1.5">
      STOCK ROOM WAREHOUSE ACCESS (SR)
    </text>
  </g>

  <!-- Main Store Header -->
  <g id="store-title-banner">
    <text x="${WIDTH / 2}" y="56" font-family="'Montserrat', system-ui, sans-serif" font-size="18" font-weight="900" fill="#0f172a" text-anchor="middle" letter-spacing="0.5">
      B' GROCERIES HYPERSTORE — STORE SCHEMATIC BLUEPRINT
    </text>
    <text x="${WIDTH / 2}" y="78" font-family="'Montserrat', system-ui, sans-serif" font-size="11" font-weight="700" fill="#77BC1F" text-anchor="middle">
      EXCEL SHEET: ${escapeXml(sheetName)} • ${items.length} LOCATIONS DETECTED • ${zoneCount} ZONES • ${fileName ? escapeXml(fileName) : 'UPLOADED PLANOGRAM'}
    </text>
  </g>

  <!-- Zones Layout -->
  ${svgZonesXml}

  <!-- Bottom Perimeter: Checkout & Entrance -->
  <g id="front-entrances" transform="translate(0, ${HEIGHT - 75})">
    <!-- Entrance -->
    <rect x="60" y="0" width="220" height="40" fill="#dcfce7" stroke="#22c55e" stroke-width="1.5" rx="8"/>
    <text x="170" y="24" font-family="'Montserrat', system-ui, sans-serif" font-size="11" font-weight="800" fill="#15803d" text-anchor="middle">
      🛒 CUSTOMER ENTRANCE / CARTS
    </text>

    <!-- Cashiers / Point of Sale -->
    <rect x="310" y="0" width="${WIDTH - 620}" height="40" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.5" rx="8"/>
    <text x="${WIDTH / 2}" y="24" font-family="'Montserrat', system-ui, sans-serif" font-size="11" font-weight="800" fill="#334155" text-anchor="middle">
      💳 CHECKOUT LANES &amp; CASHIER REGISTERS (POS 1 - 8)
    </text>

    <!-- Exit -->
    <rect x="${WIDTH - 280}" y="0" width="220" height="40" fill="#fee2e2" stroke="#ef4444" stroke-width="1.5" rx="8"/>
    <text x="${WIDTH - 170}" y="24" font-family="'Montserrat', system-ui, sans-serif" font-size="11" font-weight="800" fill="#b91c1c" text-anchor="middle">
      🚪 STORE EXIT &amp; RECEIPT CHECK
    </text>
  </g>
</svg>
    `.trim();

    const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    return {
      svgDataUri: dataUri,
      width: WIDTH,
      height: HEIGHT,
      pinPlacements,
      zonePlacements,
    };
  }

  // Fallback: If no structured 7-part codes were detected, render the Excel worksheet grid as an architectural matrix
  const numRows = Math.min(rawGrid.length, 25);
  let numCols = 1;
  for (let r = 0; r < numRows; r++) {
    if (Array.isArray(rawGrid[r])) numCols = Math.max(numCols, rawGrid[r].length);
  }
  numCols = Math.min(numCols, 15);

  const gridLeft = 60;
  const gridTop = 110;
  const gridWidth = WIDTH - 120;
  const gridHeight = HEIGHT - 200;

  const cellWidth = gridWidth / Math.max(1, numCols);
  const cellHeight = gridHeight / Math.max(1, numRows);

  let cellsXml = '';
  for (let r = 0; r < numRows; r++) {
    const row = rawGrid[r] || [];
    for (let c = 0; c < numCols; c++) {
      const val = row[c] != null ? String(row[c]).trim() : '';
      const cx = gridLeft + c * cellWidth;
      const cy = gridTop + r * cellHeight;

      const isHeader = r === 0;
      const hasValue = Boolean(val);
      const fill = isHeader ? '#1e293b' : hasValue ? '#f0fdf4' : '#ffffff';
      const stroke = isHeader ? '#0f172a' : '#cbd5e1';
      const textFill = isHeader ? '#ffffff' : '#0f172a';

      cellsXml += `
        <g id="cell-r${r}-c${c}">
          <rect x="${cx}" y="${cy}" width="${cellWidth}" height="${cellHeight}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
          ${val ? `
            <text x="${cx + cellWidth / 2}" y="${cy + cellHeight / 2 + 4}" font-family="system-ui, sans-serif" font-size="${isHeader ? 11 : 9}" font-weight="${isHeader ? 800 : 500}" fill="${textFill}" text-anchor="middle">
              ${escapeXml(val.slice(0, 20))}
            </text>
          ` : ''}
        </g>
      `;

      if (hasValue && !isHeader) {
        const pinX = ((cx + cellWidth / 2) / WIDTH) * 100;
        const pinY = ((cy + cellHeight / 2) / HEIGHT) * 100;
        pinPlacements.push({
          id: `pin-cell-r${r}-c${c}`,
          storeBlockId: `block-r${r}-c${c}`,
          x: Number(pinX.toFixed(2)),
          y: Number(pinY.toFixed(2)),
          label: val.slice(0, 24),
          code: val.slice(0, 24),
          round: `R${r + 1}`,
          block: `B${c + 1}`,
        });
      }
    }
  }

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#f8fafc"/>
  <rect x="25" y="25" width="${WIDTH - 50}" height="${HEIGHT - 50}" fill="#ffffff" stroke="#94a3b8" stroke-width="3" rx="16"/>

  <text x="${WIDTH / 2}" y="56" font-family="'Montserrat', system-ui, sans-serif" font-size="18" font-weight="900" fill="#0f172a" text-anchor="middle">
    B' GROCERIES HYPERSTORE — WORKSHEET SCHEMATIC MATRIX
  </text>
  <text x="${WIDTH / 2}" y="78" font-family="'Montserrat', system-ui, sans-serif" font-size="11" font-weight="700" fill="#77BC1F" text-anchor="middle">
    EXCEL SHEET: ${escapeXml(sheetName)} • ${numRows} ROWS × ${numCols} COLUMNS • ${fileName ? escapeXml(fileName) : ''}
  </text>

  <!-- Grid Matrix -->
  <g id="excel-grid-cells">
    ${cellsXml}
  </g>
</svg>
  `.trim();

  const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  return {
    svgDataUri: dataUri,
    width: WIDTH,
    height: HEIGHT,
    pinPlacements,
    zonePlacements,
  };
}
