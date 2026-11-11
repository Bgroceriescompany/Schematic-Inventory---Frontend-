import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import AdvanceFilterBar from '../components/AdvanceFilterBar';
import { EmptyState, PageHeader, StatCard, StatGrid } from '../components/ui';
import { blockArea, blockCode, blocksOfArea } from '../mapping/db';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { useRoles } from '../mapping/roles';
import { useAuth } from '../mapping/auth';
import { labelAreaPermission, canPrintLabelAreas } from '../utils/labelAreaAccess';
import { Barcode } from '../utils/barcodeGenerator';
import { extractPlanogramFacets, parseLocationCode } from '../utils/planogramData';

/* ───────────────────────── A4 Dimension Helpers ───────────────────────── */
// A4 = 210 × 297 mm.  Page margins ~7mm top/bottom, 6mm left/right
const A4 = {
  portrait:  { w: 210, h: 297, mT: 7, mB: 7, mL: 6, mR: 6 },
  landscape: { w: 297, h: 210, mT: 6, mB: 6, mL: 7, mR: 7 },
};

const GRID_PRESETS = {
  '3x8':  { cols: 3, rows: 8,  label: '3 × 8 (24 Labels / Page) — Compact Shelf Rail' },
  '3x7':  { cols: 3, rows: 7,  label: '3 × 7 (21 Labels / Page) — Standard Retail' },
  '2x6':  { cols: 2, rows: 6,  label: '2 × 6 (12 Labels / Page) — Large Gondola Bay' },
  '2x4':  { cols: 2, rows: 4,  label: '2 × 4 (8 Labels / Page) — XL Warehouse Bin' },
};

const AREA_OPTIONS = [
  { key: 'STORE', icon: '🏬', color: '#16a34a', tag: 'MAIN STORE', hint: 'Sales floor shelf-edge labels' },
  { key: 'STOCK_ROOM', icon: '📦', color: '#7c3aed', tag: 'STOCK ROOM', hint: 'Reserve rack & bin labels' },
  { key: 'WAREHOUSE', icon: '🏭', color: '#d97706', tag: 'WAREHOUSE', hint: 'Bulk rack & pallet labels' },
];
const AREA_BY_KEY = Object.fromEntries(AREA_OPTIONS.map((o) => [o.key, o]));

export default function QrLabelsPage() {
  const { db, globalSearchQuery, setGlobalSearchQuery } = useStore();
  const { t, pick } = useLang();
  const { user } = useAuth();
  const { getRolePermission, isRoleAdmin } = useRoles();
  const permission = (module, feature) => getRolePermission(user?.role, module, feature);
  const isAdmin = isRoleAdmin(user?.role);
  const visibleAreas = AREA_OPTIONS.filter(opt => ['READ', 'MODIFY'].includes(labelAreaPermission(opt.key, permission, isAdmin)));
  const [selectedArea, setArea] = useState('STORE');
  const area = visibleAreas.some(opt => opt.key === selectedArea) ? selectedArea : visibleAreas[0]?.key;
  const canPrintLabels = labelAreaPermission(area, permission, isAdmin) === 'MODIFY';
  const [query, setQuery] = useState('');
  const printRef = useRef(null);

  useEffect(() => {
    if (globalSearchQuery) {
      setQuery(globalSearchQuery);
      if (setGlobalSearchQuery) {
        setGlobalSearchQuery('');
      }
    }
  }, [globalSearchQuery, setGlobalSearchQuery]);

  // Print Configuration States
  const [paperSize, setPaperSize] = useState('a4'); // 'a4' | 'thermal'
  const [a4Grid, setA4Grid] = useState('3x8');
  const [orientation, setOrientation] = useState('portrait'); // 'portrait' | 'landscape'
  const [labelFormat, setLabelFormat] = useState('both'); // 'both', 'barcode', 'qr'
  const [showCategory, setShowCategory] = useState(true);
  const [showProduct, setShowProduct] = useState(true);
  const [showCutMarks, setShowCutMarks] = useState(true);

  // Multi-selection state
  const [selectedIds, setSelectedIds] = useState(null); // null means all selected

  const [filters, setFilters] = useState({
    category: 'ALL',
    merchCategory: 'ALL',
    round: 'ALL',
    side: 'ALL',
    block: 'ALL',
    cell: 'ALL',
    position: 'ALL',
    status: 'ALL',
  });

  const handleFilterChange = (key, val) => {
    setFilters((prev) => ({ ...prev, [key]: val }));
  };

  const handleResetFilters = () => {
    setQuery('');
    setFilters({
      category: 'ALL',
      merchCategory: 'ALL',
      round: 'ALL',
      side: 'ALL',
      block: 'ALL',
      cell: 'ALL',
      position: 'ALL',
      status: 'ALL',
    });
    setSelectedIds(null);
  };

  const allAreaBlocks = useMemo(() => area ? blocksOfArea(db, area) : [], [db, area]);
  const areaCounts = useMemo(
    () => Object.fromEntries(AREA_OPTIONS.map((o) => [o.key, blocksOfArea(db, o.key).length])),
    [db]
  );
  const facets = useMemo(() => extractPlanogramFacets(allAreaBlocks), [allAreaBlocks]);

  const filteredBlocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const searchTerms = q ? q.split(/\s+/).filter(Boolean) : [];

    return allAreaBlocks.filter((b) => {
      const code = b.code || blockCode(db, b) || '';
      const parsed = parseLocationCode(code, b);
      const prod = db.products.find((x) => x.id === b.productId);
      const mapping = db.mappings.find((m) => m.storeBlockId === b.id || m.stockBlockId === b.id);

      if (filters.category && filters.category !== 'ALL') {
        const bCat = (parsed?.category || '').toUpperCase();
        const floor = db.floors.find((f) => f.id === b.floorId);
        const table = floor && db.tables.find((t) => t.id === floor.tableId);
        const zone = table && db.zones.find((z) => z.id === table.zoneId);
        const zCode = (zone?.code || '').toUpperCase();
        const filterCatUpper = filters.category.toUpperCase();
        if (bCat !== filterCatUpper && zCode !== filterCatUpper) return false;
      }

      if (filters.merchCategory && filters.merchCategory !== 'ALL') {
        const filterM = filters.merchCategory.toLowerCase();
        const bMEn = (parsed?.categoryEn || b.categoryEn || '').toLowerCase();
        const bMKm = (parsed?.categoryKm || b.categoryKm || '').toLowerCase();
        const bMDesc = (parsed?.categoryDesc || b.categoryDesc || '').toLowerCase();
        if (bMEn !== filterM && !bMDesc.includes(filterM) && !bMKm.includes(filterM)) return false;
      }

      if (filters.round && filters.round !== 'ALL') {
        if ((parsed?.round || '').toUpperCase() !== filters.round.toUpperCase()) return false;
      }
      if (filters.side && filters.side !== 'ALL') {
        if ((parsed?.side || '').toUpperCase() !== filters.side.toUpperCase()) return false;
      }
      if (filters.block && filters.block !== 'ALL') {
        if ((parsed?.block || '').toUpperCase() !== filters.block.toUpperCase()) return false;
      }
      if (filters.cell && filters.cell !== 'ALL') {
        if ((parsed?.cell || '').toUpperCase() !== filters.cell.toUpperCase()) return false;
      }
      if (filters.position && filters.position !== 'ALL') {
        if ((parsed?.position || '').toUpperCase() !== filters.position.toUpperCase()) return false;
      }
      if (filters.status && filters.status !== 'ALL') {
        if (filters.status === 'assigned' && !b.productId) return false;
        if (filters.status === 'empty' && b.productId) return false;
        if (filters.status === 'mapped' && !mapping) return false;
      }

      if (searchTerms.length > 0) {
        const textToSearch = [
          code, parsed?.category || '', parsed?.categoryEn || '', parsed?.categoryKm || '',
          parsed?.categoryDesc || '', parsed?.round || '', parsed?.side || '',
          parsed?.block || '', parsed?.cell || '', parsed?.position || '',
          prod?.sku || '', prod?.nameEn || '', prod?.nameKm || '', mapping?.code || '',
        ].join(' ').toLowerCase();
        if (!searchTerms.every((term) => textToSearch.includes(term))) return false;
      }
      return true;
    });
  }, [allAreaBlocks, filters, query, db]);

  // Labels to print based on selection
  const labelsToPrint = useMemo(() => {
    if (selectedIds === null) return filteredBlocks;
    return filteredBlocks.filter((b) => selectedIds.has(b.id));
  }, [filteredBlocks, selectedIds]);

  const gridPreset = GRID_PRESETS[a4Grid] || GRID_PRESETS['3x8'];
  const labelsPerPage = paperSize === 'thermal' ? 1 : gridPreset.cols * gridPreset.rows;
  const estimatedPages = Math.ceil(labelsToPrint.length / labelsPerPage);
  const allFilteredSelected = filteredBlocks.length > 0 && labelsToPrint.length === filteredBlocks.length;

  // Toggle selection
  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(null);
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev === null ? filteredBlocks.map((b) => b.id) : prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isSelected = (id) => (selectedIds === null ? true : selectedIds.has(id));

  /* ─────────────────── Print via Popup Window ─────────────────── */
  // Opens a new window with ONLY the labels — no sidebar, topbar, or any app UI.
  // This completely solves the "sidebar showing in print preview" issue.
  const handlePrint = () => {
    if (!canPrintLabels || !canPrintLabelAreas(labelsToPrint.map(b => blockArea(db, b)), permission, isAdmin)) return;
    if (!printRef.current || labelsToPrint.length === 0) return;

    const thermal = paperSize === 'thermal';
    const dim = A4[orientation];
    const pageSize = thermal ? '80mm 50mm' : `A4 ${orientation}`;
    const pageWidth = thermal ? 76 : dim.w - dim.mL - dim.mR;
    const pageHeight = thermal ? 46 : dim.h - dim.mT - dim.mB;
    const { cols, rows } = gridPreset;

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      alert('Please allow popups to print labels.');
      return;
    }

    // Print only selected labels and paginate independently of the responsive preview.
    const selectedKeys = new Set(labelsToPrint.map((b) => String(b.id)));
    const cards = Array.from(printRef.current.children)
      .filter((card) => selectedKeys.has(card.dataset.labelId))
      .map((card) => {
        const clone = card.cloneNode(true);
        clone.querySelectorAll('.no-print').forEach((node) => node.remove());
        clone.style.opacity = '1';
        return clone.outerHTML;
      });
    const pages = [];
    for (let i = 0; i < cards.length; i += labelsPerPage) {
      pages.push(`<section class="labels-print-page">${cards.slice(i, i + labelsPerPage).join('')}</section>`);
    }

    printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>B'Groceries — Print Labels</title>
  <style>
    @page {
      size: ${pageSize};
      margin: ${thermal ? '2mm' : `${dim.mT}mm ${dim.mR}mm ${dim.mB}mm ${dim.mL}mm`};
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #ffffff;
      color: #000000;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    .no-print { display: none !important; }

    /* ── Label Grid ── */
    .labels-print-page {
      display: grid;
      grid-template-columns: repeat(${thermal ? 1 : cols}, minmax(0, 1fr));
      grid-template-rows: repeat(${thermal ? 1 : rows}, minmax(0, 1fr));
      gap: ${thermal ? '0' : '2mm'};
      width: ${pageWidth}mm;
      height: ${pageHeight}mm;
      padding: 0;
      margin: 0;
      break-after: page;
    }
    .labels-print-page:last-child { break-after: auto; }

    /* ── Individual Label ── */
    .label-card-print {
      page-break-inside: avoid;
      break-inside: avoid;
      background: #ffffff;
      color: #000000;
      border: 2px solid #0f172a;
      border-radius: 5px;
      padding: ${thermal ? '3mm' : '2mm 2.5mm'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: ${thermal ? '2mm' : '1.5mm'};
      box-sizing: border-box;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .label-card-print.cut-marks {
      border: 1.5px dashed #64748b;
    }

    .label-card-print { min-width: 0; min-height: 0; }

    /* ── SVG sizing ── */
    svg { max-width: 100%; height: auto; display: block; }

    /* ── QR Code Container ── */
    .qr-container {
      background: #ffffff;
      padding: 1mm;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #e2e8f0;
      border-radius: 2px;
    }

    /* ── Barcode Container ── */
    .barcode-container {
      background: #ffffff;
      padding: 1mm 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border-top: 1.5px solid #f1f5f9;
      margin-top: auto;
    }
  </style>
</head>
<body>
  ${pages.join('')}
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.onafterprint = function() { window.close(); };
        window.print();
      }, 400);
    };
  </script>
</body>
</html>`);

    printWindow.document.close();
  };

  /* ─────────────────── Render a single label ─────────────────── */
  const renderLabel = (b, index) => {
    const selected = isSelected(b.id);
    const code = b.code || blockCode(db, b);
    const parsed = parseLocationCode(code, b);
    const p = db.products.find((x) => x.id === b.productId);
    const m = db.mappings.find((x) => x.storeBlockId === b.id || x.stockBlockId === b.id);
    const a = blockArea(db, b);
    const areaMeta = AREA_BY_KEY[a] || AREA_BY_KEY.STORE;
    const canonicalCode = String(b.canonicalCode || b.fullCode || b.locationCode || code).trim().toUpperCase();

    const isCompact = a4Grid === '3x8';
    const qrSize = isCompact ? (labelFormat === 'qr' ? 68 : 52) : labelFormat === 'qr' ? 84 : 64;
    const barcodeHeight = isCompact ? 24 : 32;
    const barcodeWidth = isCompact ? 1.15 : 1.4;

    return (
      <div
        key={b.id}
        data-label-id={b.id}
        className={`label-card-print ${showCutMarks ? 'cut-marks' : ''} ${paperSize === 'thermal' ? 'thermal' : ''}`}
        style={{
          opacity: selected ? 1 : 0.45,
          background: '#ffffff',
          border: showCutMarks ? '1.5px dashed #64748b' : '2px solid #1e293b',
          borderTop: `4px solid ${areaMeta.color}`,
          borderRadius: '6px',
          padding: isCompact ? '6px 8px' : '8px 11px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '5px',
          position: 'relative',
          boxSizing: 'border-box',
          transition: 'opacity 0.2s',
          boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
        }}
      >
        {/* Checkbox Selector (Screen only — hidden in print window) */}
        <div
          className="no-print"
          style={{ position: 'absolute', top: '5px', right: '5px', zIndex: 2 }}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => toggleSelectOne(b.id)}
            title="Toggle include in print"
            style={{ width: '16px', height: '16px', cursor: 'pointer', padding: 0, accentColor: areaMeta.color }}
          />
        </div>

        {parsed.isValid && <div style={{ fontSize: '9px', color: '#334155', fontWeight: 700 }}>{[parsed.round, parsed.side ? 'Face ' + parsed.side : ''].filter(Boolean).join(' ')}</div>}
        {/* Label Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #0f172a',
            paddingBottom: '3px',
            paddingRight: '20px',
            fontSize: '0.64rem',
            fontWeight: 800,
            color: '#0f172a',
          }}
        >
          <span style={{ letterSpacing: '0.4px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            {areaMeta.icon} B'GROCERIES
            <span
              style={{
                background: areaMeta.color,
                color: '#ffffff',
                padding: '2px 6px',
                borderRadius: '4px',
                fontSize: '0.56rem',
                fontWeight: 800,
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              {areaMeta.tag}
            </span>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {b.temperatureClass && (
              <span
                style={{
                  background: b.temperatureClass === 'FROZEN' ? '#3730a3' : b.temperatureClass === 'CHILLED' ? '#0369a1' : '#475569',
                  color: '#ffffff',
                  padding: '2px 5px',
                  borderRadius: '4px',
                  fontSize: '0.56rem',
                  fontWeight: 800,
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              >
                {b.temperatureClass}
              </span>
            )}
            {parsed?.category && (
              <span
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '0.58rem',
                  fontWeight: 700,
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              >
                {parsed.category}
              </span>
            )}
          </div>
        </div>

        {/* Main Content Area */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minHeight: '48px' }}>
          {/* QR Code */}
          {labelFormat !== 'barcode' && (
            <div
              className="qr-container"
              style={{
                flexShrink: 0,
                background: '#ffffff',
                padding: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1.5px solid #e2e8f0',
                borderRadius: '4px',
              }}
            >
              <QRCodeSVG value={canonicalCode} size={qrSize} level="M" />
            </div>
          )}

          {/* Canonical location code and optional category/product details */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {/* Canonical Location Code: Large Text */}
            <div
              style={{
                fontWeight: 900,
                fontSize: isCompact ? '0.88rem' : '1.02rem',
                letterSpacing: '0.15px',
                color: '#0f172a',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.25,
              }}
              title={canonicalCode}
            >
              {canonicalCode}
            </div>

            {/* Bilingual Category */}
            {showCategory && parsed?.isValid && (
              <div
                style={{
                  fontSize: isCompact ? '0.64rem' : '0.7rem',
                  fontWeight: 700,
                  color: '#1e3a8a',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                🏷️ {parsed.categoryEn || b.categoryEn}
                {(parsed.categoryKm || b.categoryKm) && (parsed.categoryKm !== (parsed.categoryEn || b.categoryEn)) && (
                  <span> • {parsed.categoryKm || b.categoryKm}</span>
                )}
              </div>
            )}


            {/* Product Details */}
            {showProduct && p && (
              <div
                style={{
                  fontSize: isCompact ? '0.62rem' : '0.68rem',
                  color: '#0f172a',
                  fontWeight: 700,
                  borderTop: '1px dashed #cbd5e1',
                  paddingTop: '2px',
                  marginTop: '2px',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.nameEn}
                </span>
                {p.price && <span style={{ color: '#10b981', fontWeight: 800, marginLeft: '4px' }}>${Number(p.price).toFixed(2)}</span>}
              </div>
            )}
          </div>
        </div>

        {/* Linear Barcode (Code 128) */}
        {labelFormat !== 'qr' && (
          <div
            className="barcode-container"
            style={{
              width: '100%',
              textAlign: 'center',
              overflow: 'hidden',
              borderTop: '2px solid #f1f5f9',
              paddingTop: '3px',
              marginTop: 'auto',
              background: '#ffffff',
            }}
          >
            <Barcode
              value={canonicalCode}
              format="CODE128"
              width={barcodeWidth}
              height={barcodeHeight}
              fontSize={10}
              displayValue={false}
              lineColor="#000000"
              background="transparent"
            />
            <div
              style={{
                fontSize: '0.64rem',
                fontFamily: 'monospace',
                fontWeight: 700,
                letterSpacing: '0.9px',
                marginTop: '1px',
                color: '#1e293b',
              }}
            >
              {canonicalCode}
            </div>
          </div>
        )}
      </div>
    );
  };

  /* ─────────────────── Page Render ─────────────────── */
  return (
    <div className="page">
      {/* Page Header */}
      <PageHeader
        icon="bookmark"
        eyebrow="B'Groceries Hyperstore • Barcode & QR Label Printing"
        title="Shelf Tag & Barcode Labels"
        desc="Print retail shelf edge labels, barcode stickers, and QR tags on standard A4 paper sheets or thermal sticker rolls."
        actions={
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {canPrintLabels ? (
              <button
                className="btn primary lg"
                disabled={labelsToPrint.length === 0}
                onClick={handlePrint}
                style={{ fontWeight: 800, padding: '0.65rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                🖨️ {t('qr.print')} {paperSize === 'a4' ? `A4 ${orientation === 'landscape' ? '↔️' : '↕️'} (${labelsToPrint.length})` : `Thermal (${labelsToPrint.length})`}
              </button>
            ) : (
              <span className="badge info" style={{ padding: '8px 14px', fontSize: 13 }}>
                👁️ View Only Mode
              </span>
            )}
          </div>
        }
      />

      {/* Stats Summary */}
      <StatGrid>
        <StatCard icon="bookmark" tone="green" label="Available Labels" value={filteredBlocks.length} />
        <StatCard
          icon="bag"
          tone="orange"
          label="Selected to Print"
          value={labelsToPrint.length}
          hint={paperSize === 'a4' ? `~${estimatedPages} A4 Pages (${labelsPerPage}/page)` : `${labelsToPrint.length} Thermal Stickers`}
        />
        <StatCard
          icon="tools"
          tone="blue"
          label="Paper Format"
          value={paperSize === 'a4' ? `A4 ${orientation === 'landscape' ? 'Landscape' : 'Portrait'} (${a4Grid})` : 'Thermal 80×50mm'}
          hint={labelFormat === 'both' ? 'Barcode + QR' : labelFormat === 'barcode' ? 'Barcode Only' : 'QR Only'}
        />
      </StatGrid>

      {/* ── Print Control Panel (Screen only) ── */}
      <div
        className="card no-print"
        style={{
          padding: '1.25rem',
          background: 'var(--card-bg, #ffffff)',
          border: '1px solid var(--border)',
          borderRadius: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.25rem' }}>⚙️</span>
            <strong style={{ fontSize: '0.95rem', color: 'var(--text)' }}>Print Setup & Page Layout</strong>
          </div>

          {/* Quick Selection Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button type="button" className="btn small ghost" onClick={toggleSelectAll}>
              {allFilteredSelected ? '✕ Deselect All' : '✓ Select All Filtered'}
            </button>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              ({labelsToPrint.length} of {filteredBlocks.length} selected)
            </span>
          </div>
        </div>

        {/* Row 1: Paper Size, Orientation, Code Type, Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1rem',
            paddingTop: '0.5rem',
            borderTop: '1px solid var(--border)',
          }}
        >
          {/* 1. Paper Size */}
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
              📄 PAPER SIZE:
            </label>
            <div className="segmented pill" style={{ width: '100%' }}>
              <button type="button" className={paperSize === 'a4' ? 'active' : ''} onClick={() => setPaperSize('a4')} style={{ flex: 1 }}>
                📄 A4 Sheet
              </button>
              <button type="button" className={paperSize === 'thermal' ? 'active' : ''} onClick={() => setPaperSize('thermal')} style={{ flex: 1 }}>
                🏷️ Thermal (80×50mm)
              </button>
            </div>
          </div>

          {/* 2. Page Orientation (A4 only) */}
          {paperSize === 'a4' && (
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
                🔄 PAGE ORIENTATION:
              </label>
              <div className="segmented pill" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={orientation === 'portrait' ? 'active' : ''}
                  onClick={() => {
                    setOrientation('portrait')
                    setA4Grid('3x8')
                  }}
                  style={{ flex: 1 }}
                >
                  ↕️ Portrait
                </button>
                <button
                  type="button"
                  className={orientation === 'landscape' ? 'active' : ''}
                  onClick={() => {
                    setOrientation('landscape')
                    setA4Grid('2x6')
                  }}
                  style={{ flex: 1 }}
                >
                  ↔️ Landscape
                </button>
              </div>
            </div>
          )}

          {/* 3. Code Type */}
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
              🏷️ CODE TYPE:
            </label>
            <div className="segmented pill" style={{ width: '100%' }}>
              <button type="button" className={labelFormat === 'both' ? 'active' : ''} onClick={() => setLabelFormat('both')} style={{ flex: 1 }} title="Both Barcode + QR">
                Both
              </button>
              <button type="button" className={labelFormat === 'barcode' ? 'active' : ''} onClick={() => setLabelFormat('barcode')} style={{ flex: 1 }} title="Code 128 Barcode only">
                Barcode
              </button>
              <button type="button" className={labelFormat === 'qr' ? 'active' : ''} onClick={() => setLabelFormat('qr')} style={{ flex: 1 }} title="QR Code only">
                QR
              </button>
            </div>
          </div>

          {/* 4. A4 Grid Template Preset */}
          {paperSize === 'a4' && (
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
                📐 LABELS PER SHEET:
              </label>
              <select
                value={a4Grid}
                onChange={(e) => setA4Grid(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  background: 'var(--bg, #f8fafc)',
                }}
              >
                {Object.entries(GRID_PRESETS).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Row 2: Content Toggles */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '1.25rem',
            paddingTop: '0.5rem',
            borderTop: '1px solid var(--border)',
            fontSize: '0.82rem',
          }}
        >
          <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>LABEL CONTENT:</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={showCategory} onChange={(e) => setShowCategory(e.target.checked)} />
            <span>🏷️ Category (Bilingual)</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={showProduct} onChange={(e) => setShowProduct(e.target.checked)} />
            <span>📦 Product & Price</span>
          </label>
          {paperSize === 'a4' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={showCutMarks} onChange={(e) => setShowCutMarks(e.target.checked)} />
              <span>✂️ Cut Marks</span>
            </label>
          )}

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="count-pill light" style={{ fontSize: '0.78rem' }}>
              {paperSize === 'a4' ? `~${estimatedPages} A4 Page${estimatedPages > 1 ? 's' : ''} (${orientation})` : 'Continuous Roll'}
            </span>
          </div>
        </div>
      </div>

      {/* Area Switcher — Store Area / Stock Room / Warehouse */}
      <div
        className="no-print"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '0.75rem',
          marginBottom: '0.75rem',
        }}
      >
        {visibleAreas.map((opt) => {
          const active = area === opt.key;
          const count = areaCounts[opt.key] || 0;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setArea(opt.key);
                handleResetFilters();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                border: `2px solid ${active ? opt.color : 'var(--border)'}`,
                background: active ? `color-mix(in srgb, ${opt.color} 8%, transparent)` : 'var(--card-bg, #ffffff)',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.15s ease',
                boxShadow: active ? `0 4px 14px color-mix(in srgb, ${opt.color} 20%, transparent)` : 'none',
                width: '100%',
              }}
            >
              <span
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.25rem',
                  background: `color-mix(in srgb, ${opt.color} 12%, transparent)`,
                  flexShrink: 0,
                }}
              >
                {opt.icon}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 800, fontSize: '0.9rem', color: active ? opt.color : 'var(--text)' }}>
                  {t(`area.${opt.key}`)}
                </span>
                <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {opt.hint}
                </span>
              </span>
              <span
                style={{
                  minWidth: 32,
                  padding: '2px 10px',
                  borderRadius: 999,
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  textAlign: 'center',
                  color: active ? '#ffffff' : opt.color,
                  background: active ? opt.color : `color-mix(in srgb, ${opt.color} 12%, transparent)`,
                }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Advance Filter Bar */}
      <AdvanceFilterBar
        searchQuery={query}
        onSearchChange={setQuery}
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        facets={facets}
        totalCount={allAreaBlocks.length}
        filteredCount={filteredBlocks.length}
        showViewMode={false}
        scanOrigin="labels"
      />

      {filteredBlocks.length === 0 && (
        <EmptyState
          icon="bookmark"
          title={allAreaBlocks.length === 0 ? t('common.empty') : t('ui.noResults')}
          desc={allAreaBlocks.length === 0 ? t('qr.pageDesc') : t('ui.tryAgain')}
        />
      )}

      {/* Printable Labels Grid (the ref is used by handlePrint to grab HTML) */}
      <div
        ref={printRef}
        className={`labels-print-container ${paperSize === 'a4' ? `grid-${a4Grid}` : 'grid-thermal'}`}
        style={{
          display: 'grid',
          gridTemplateColumns:
            paperSize === 'thermal'
              ? 'repeat(auto-fill, minmax(280px, 1fr))'
              : a4Grid === '3x8' || a4Grid === '3x7'
              ? 'repeat(auto-fill, minmax(240px, 1fr))'
              : 'repeat(auto-fill, minmax(320px, 1fr))',
          gap: '8px',
          marginTop: '1rem',
        }}
      >
        {filteredBlocks.map((b, i) => renderLabel(b, i))}
      </div>
    </div>
  );
}
