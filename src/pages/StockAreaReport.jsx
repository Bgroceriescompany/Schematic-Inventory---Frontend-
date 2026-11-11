import ProductPicture from '../components/ProductPicture';
import React, { useMemo, useState } from 'react';
import { Download, Package, Store, Warehouse, Boxes, LayoutGrid, List, Search, X } from 'lucide-react';
import { buildStockReport, summarizeStock, REPORT_AREAS, AREA_LABELS } from '../utils/stockReport';
import { exportPhotoReport } from '../utils/reportPhotoExport';

export default function StockAreaReport({ stock, products, locations, loading, error, isKh }) {
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [area, setArea] = useState('ALL');
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('ALL');
  const [page, setPage] = useState(1);
  const [view, setView] = useState('table');
  const pageSize = 8;
  const areaIcons = { STORE: Store, STOCK_ROOM: Boxes, WAREHOUSE: Warehouse };
  const visibleRows = rows => rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const all = useMemo(() => buildStockReport(stock, products, locations), [stock, products, locations]);
  const areaRows = all.filter(r => area === 'ALL' || r.area === area);
  const options = [...new Set(areaRows.map(r => r.locationCode))].sort();
  const rows = areaRows.filter(r => (location === 'ALL' || r.locationCode === location) &&
    [r.sku, r.name, r.barcode, r.locationCode, r.batchNo].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const summary = summarizeStock(rows);
  const number = value => value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const label = id => isKh ? ({ STORE: 'ហាងសំខាន់', STOCK_ROOM: 'ឃ្លាំងស្តុក', WAREHOUSE: 'ឃ្លាំង' }[id] || AREA_LABELS[id] || id) : AREA_LABELS[id] || id;
  const headers = ['Area', 'Location', 'SKU', 'Product', 'Barcode', 'Batch', 'Quantity', 'Unit', 'Unit cost', 'Stock value'];
  const data = rows.map(r => [AREA_LABELS[r.area] || r.area, r.locationCode, r.sku, r.name, r.barcode, r.batchNo || '', r.qty ?? '', r.unit, r.cost ?? '', r.value ?? '']);
  const exportRows = async () => {
    if (exporting) return;
    setExporting(true); setExportMessage('Preparing pictures…');
    try { const missing = await exportPhotoReport({ filename: `Stock_By_Area_${area}_${new Date().toISOString().slice(0, 10)}.xlsx`, sheetName: 'Stock by Area', title: `Stock by Area — ${area === 'ALL' ? 'All areas' : label(area)}`, headers, data, images: rows.map(row => row.imageUrl) });
      setExportMessage(missing ? `Exported. ${missing} pictures unavailable; see file.` : 'Exported with product pictures.');
    } catch (error) { setExportMessage('Export failed: ' + error.message); } finally { setExporting(false); }
  };
  return <section className="stock-area-report" aria-label="Stock by area dashboard">
    <div className="area-report-heading"><div><span className="reports-eyebrow">INVENTORY SNAPSHOT</span><h2>{isKh ? 'ស្តុកតាមតំបន់' : 'Stock by area'}</h2><p>Compare your three stock areas, then explore products by location.</p></div>
      <button className="area-action primary" onClick={exportRows} disabled={exporting || loading || !!error || !rows.length}><Download size={16}/> {exporting ? (isKh ? 'កំពុងរៀបចំ Excel…' : 'Preparing Excel…') : (isKh ? 'ទាញយក Excel តាមតម្រង' : 'Export filtered Excel')}</button>
    </div>
    {exportMessage && <p className="no-print" role="status">{exportMessage}</p>}
    {error ? <div role="alert" className="area-report-error">{error} Use Refresh to retry. Stock totals are unavailable.</div> : loading ? <p role="status">Loading all location balances…</p> : <>
      <div className="area-report-cards">{REPORT_AREAS.map(id => {
        const totals = summarizeStock(all.filter(r => r.area === id));
        const Icon = areaIcons[id];
        return <button key={id} className={`area-report-card ${id.toLowerCase()} ${area === id ? 'selected' : ''}`} aria-pressed={area === id} onClick={() => { setArea(id); setLocation('ALL'); setPage(1); }}>
          <span className="area-card-title"><span className="area-card-icon"><Icon size={22}/></span> {label(id)}<span className="area-card-arrow">↗</span></span><strong>{number(totals.qty)} <small>units</small></strong>
          <span>{totals.products} products · {totals.locations} recorded locations</span><span className="area-card-value">Cost value: {number(totals.missing === all.filter(r => r.area === id).length && totals.missing > 0 ? null : totals.value)}{totals.missing > 0 ? ' (partial)' : ''}</span>
        </button>;
      })}</div>
      <div className="area-explorer-heading"><div><h3>Product explorer <span>{rows.length}</span></h3><p>Pictures, quantities and locations in one place.</p></div><div className="report-view-switch" aria-label="Display style"><button onClick={() => setView('table')} aria-pressed={view === 'table'}><List size={15}/> Table</button><button onClick={() => setView('cards')} aria-pressed={view === 'cards'}><LayoutGrid size={15}/> Product cards</button></div></div>
      <div className="area-report-controls">
        <label>Area<select value={area} onChange={e => { setArea(e.target.value); setLocation('ALL'); setPage(1); }}><option value="ALL">All areas</option>{[...REPORT_AREAS, 'RECEIVING', 'UNKNOWN'].map(id => <option key={id} value={id}>{label(id)}</option>)}</select></label>
        <label>Location<select value={location} onChange={e => { setLocation(e.target.value); setPage(1); }}><option value="ALL">All locations</option>{options.map(code => <option key={code}>{code}</option>)}</select></label>
        <label className="area-report-search">Search products<input value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="SKU, barcode, product, batch or location" /></label>
      </div>
      {(area !== 'ALL' || location !== 'ALL' || query) && <button className="area-reset-filters" onClick={() => { setArea('ALL'); setLocation('ALL'); setQuery(''); setPage(1); }}><X size={13}/> Clear filters</button>}
      <p className="area-report-summary">{rows.length} balance rows · {summary.products} products · {number(summary.qty)} units · Recorded cost value: {number(summary.missing > 0 && summary.missing === rows.length ? null : summary.value)}{summary.missing > 0 && ` · ${summary.missing} rows have missing quantity or cost; valuation is partial.`}</p>
      <p className="area-print-context">Area: {area === 'ALL' ? 'All areas' : label(area)} · Location: {location} · Search: {query || 'None'} · Generated: {new Date().toLocaleString()}</p>
      <div className={`area-report-table-wrap ${view === 'cards' ? 'area-table-print-only' : ''}`}><table className="report-table"><thead><tr>{['Product', 'Area / Location', 'Batch', 'Quantity', 'Unit cost', 'Stock value'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
        {!rows.length && <tr><td colSpan={6}>No recorded stock matches these filters.</td></tr>}
        {rows.map((r, i) => <tr key={r.id || `${r.productKey}-${i}`} className={i < (currentPage - 1) * pageSize || i >= currentPage * pageSize ? 'area-print-row' : ''}>
          <td><div className="report-product-cell"><ProductPicture src={r.imageUrl} name={r.name}/><div><strong>{r.name}</strong><small>{r.sku}{r.barcode ? ' · ' + r.barcode : ''}</small></div></div></td><td><span className={'report-area-badge ' + r.area.toLowerCase()}>{label(r.area)}</span><small className="report-location-code">{r.locationCode}</small></td><td>{r.batchNo || '—'}</td><td className="report-quantity">{number(r.qty)} <small>{r.unit}</small></td><td>{number(r.cost)}</td><td className="report-quantity">{number(r.value)}</td>
        </tr>)}
      </tbody></table></div>
      {view === 'cards' && !rows.length && <p className="report-gallery-empty">No products match these filters. Try another area or clear your search.</p>}
      {view === 'cards' && <div className="report-product-gallery">{visibleRows(rows).map((r, i) => <article className="report-product-tile" key={r.id || i}><div className="report-product-tile-top"><ProductPicture src={r.imageUrl} name={r.name} large/><span className={'report-area-badge ' + r.area.toLowerCase()}>{label(r.area)}</span></div><small>{r.sku}</small><h4>{r.name}</h4><p>{r.locationCode}</p><div className="report-product-tile-bottom"><strong>{number(r.qty)} <small>{r.unit}</small></strong><span>Value {number(r.value)}</span></div>{r.batchNo && <small>Batch {r.batchNo}</small>}</article>)}</div>}
      <div className="report-pagination"><span>Page {currentPage} of {pages} · Print and export include all {rows.length} filtered rows.</span><div><button className="area-action" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button> <button className="area-action" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button></div></div>
    </>}
  </section>;
}
