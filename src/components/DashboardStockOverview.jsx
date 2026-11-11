import React, { useMemo, useState } from 'react';
import { Store, Warehouse, Boxes, PackageOpen, ArrowRight, RefreshCw } from 'lucide-react';
import ProductPicture from './ProductPicture';
import DashboardStockCharts from './DashboardStockCharts';
import ProductStockLocationsModal from './ProductStockLocationsModal';
import { groupDashboardProducts, stockAreaTotals } from '../utils/dashboardStock';
import { AREA_LABELS } from '../utils/stockReport';

const icons = { STORE: Store, STOCK_ROOM: Boxes, WAREHOUSE: Warehouse, RECEIVING: PackageOpen };
export default function DashboardStockOverview({ rows, loading, error, onRefresh, onReports, isKh, balanceLabel }) {
  const [query, setQuery] = useState('');
  const [selectedProductKey, setSelectedProductKey] = useState(null);
  const [selectedArea, setSelectedArea] = useState('ALL');
  const [galleryPage, setGalleryPage] = useState(1);
  const areaLabel = area => isKh ? ({ STORE: 'ហាងសំខាន់', STOCK_ROOM: 'ឃ្លាំងស្តុក', WAREHOUSE: 'ឃ្លាំង', RECEIVING: 'កន្លែងទទួលទំនិញ' }[area] || area) : (area === 'RECEIVING' ? 'Receive Stage' : AREA_LABELS[area] || area);
  const areaRows = useMemo(() => selectedArea === 'ALL' ? rows : rows.filter(row => row.area === selectedArea), [rows, selectedArea]);
  const selectedProduct = useMemo(() => {
    const productRows = areaRows.filter(row => row.productKey === selectedProductKey);
    if (!productRows.length) return null;
    const product = productRows[0];
    return { code: product.sku, name: { en: product.name, kh: product.name }, barcode: product.barcode,
      image: product.imageUrl, uom: product.unit,
      stockLocations: productRows.map(row => ({ ...row, locationArea: row.area })) };
  }, [areaRows, selectedProductKey]);
  const totals = useMemo(() => stockAreaTotals(rows), [rows]);
  const products = useMemo(() => groupDashboardProducts(rows), [rows]);
  const areaProducts = useMemo(() => groupDashboardProducts(areaRows), [areaRows]);
  const matched = areaProducts.filter(p => `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(query.toLowerCase().trim()));
  const pageSize = 6;
  const galleryPages = Math.max(1, Math.ceil(matched.length / pageSize));
  const activePage = Math.min(galleryPage, galleryPages);
  const visibleProducts = matched.slice((activePage - 1) * 6, activePage * 6);
  const selectArea = area => { setSelectedArea(area); setQuery(''); setGalleryPage(1); setSelectedProductKey(null); };
  const max = Math.max(1, ...totals.map(a => a.qty));
  const n = value => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return <section className="dashboard-stock-overview" aria-label="Stock overview">
    <div className="dashboard-stock-heading"><div><span className="dashboard-eyebrow">{isKh ? 'ស្តុកតាមទីតាំង' : 'YOUR STOCK AT A GLANCE'}</span><h2>{isKh ? 'ហាង និងឃ្លាំង' : 'One view. Four stock areas.'}</h2><p>{isKh ? 'សមតុល្យស្តុកដែលបានកត់ត្រាតាមទីតាំង' : 'Recorded location balances, with product pictures for quick recognition.'}</p></div>
      <div className="dashboard-stock-actions"><button className="btn ghost" onClick={onRefresh} disabled={loading}><RefreshCw size={15}/> {isKh ? 'ទាញយកឡើងវិញ' : 'Refresh'}</button><button className="btn primary" onClick={onReports}>{isKh ? 'របាយការណ៍' : 'Open reports'} <ArrowRight size={15}/></button></div>
    </div>
    {balanceLabel && <p className="dashboard-gallery-note">{balanceLabel}</p>}
    {loading ? <p role="status">Loading current stock…</p> : error ? <p className="dashboard-stock-error" role="alert">{error}</p> : <>
      <div className="dashboard-area-grid">{totals.map(({ area, qty, products: count }) => { const Icon = icons[area]; return <button type="button" className={`dashboard-area-card ${area.toLowerCase()} ${selectedArea === area ? 'selected' : ''}`} key={area} aria-pressed={selectedArea === area} aria-label={`${isKh ? 'មើលទំនិញ' : 'Show products in'} ${areaLabel(area)}`} onClick={() => selectArea(area)}>
        <div className="dashboard-area-title"><span className="dashboard-area-icon"><Icon size={24}/></span><h3>{isKh ? ({ STORE: 'ហាងសំខាន់', STOCK_ROOM: 'ឃ្លាំងស្តុក', WAREHOUSE: 'ឃ្លាំង', RECEIVING: 'កន្លែងទទួលទំនិញ' }[area]) : (area === 'RECEIVING' ? 'Receive Stage' : AREA_LABELS[area])}</h3></div>
        <strong>{n(qty)} <small>{isKh ? 'ឯកតា' : 'units'}</small></strong><p>{count} {isKh ? 'មុខទំនិញមានស្តុក' : 'products with stock'}</p>
        <div className="dashboard-area-bar" aria-hidden="true"><span style={{ width: `${Math.max(0, qty) / max * 100}%` }}/></div>
        <span className="dashboard-area-link">{isKh ? 'មើលទំនិញ' : 'View products'} <ArrowRight size={14}/></span>
      </button>; })}</div>
      <div className="dashboard-stock-heading gallery-heading"><div><h3>{selectedArea === 'ALL' ? (isKh ? 'រូបភាពទំនិញ' : 'Product stock gallery') : areaLabel(selectedArea)}</h3><p>{isKh ? 'ស្វែងរកទំនិញ · ចុចលើទំនិញដើម្បីមើលទីតាំង និងចំនួនស្តុក' : 'Search your stock · Select a product to view its locations · Quantities include all batches.'}</p></div><input aria-label="Search stock gallery" placeholder="Search name, SKU or barcode" value={query} onChange={e => { setQuery(e.target.value); setGalleryPage(1); }} /></div>
      {!matched.length ? <p className="dashboard-stock-empty">{query ? 'No products match your search.' : selectedArea !== 'ALL' ? 'No products recorded in this area yet.' : 'No location stock has been recorded yet.'}</p> : <div className="dashboard-product-grid">{visibleProducts.map(p => <article className="dashboard-product-card" key={p.productKey}>
        <button type="button" className="dashboard-product-location-trigger" aria-label={`${isKh ? 'មើលទីតាំងស្តុក' : 'View stock locations for'} ${p.name} (${p.sku})`} onClick={() => setSelectedProductKey(p.productKey)} />
        <ProductPicture src={p.imageUrl} name={p.name} large preview={false}/><div><small>{p.sku}</small><h4>{p.name}</h4><strong>{n(p.total)} <small>{p.unit}</small></strong><div className="dashboard-product-areas">{Object.entries(p.areas).map(([area, qty]) => <span key={area}>{AREA_LABELS[area] || area}: <b>{n(qty)}</b></span>)}</div></div>
      </article>)}</div>}
      <div className="dashboard-gallery-pagination">
        <span role="status">{selectedArea === 'ALL' ? (isKh ? 'តំបន់ទាំងអស់' : 'All areas') : areaLabel(selectedArea)} · {matched.length} {isKh ? 'មុខទំនិញ' : 'products'}</span>
        {selectedArea !== 'ALL' && <button type="button" className="btn ghost" onClick={() => selectArea('ALL')}>{isKh ? 'បង្ហាញទាំងអស់' : 'Show all areas'}</button>}
        {galleryPages > 1 && <div className="dashboard-stock-actions">
          <button type="button" className="btn ghost" disabled={activePage === 1} onClick={() => setGalleryPage(activePage - 1)}>{isKh ? 'មុន' : 'Previous'}</button>
          <span>{activePage} / {galleryPages}</span>
          <button type="button" className="btn ghost" disabled={activePage === galleryPages} onClick={() => setGalleryPage(activePage + 1)}>{isKh ? 'បន្ទាប់' : 'Next'}</button>
        </div>}
      </div>
      <DashboardStockCharts rows={rows} products={products} isKh={isKh} />
    </>}
    {selectedProduct && <ProductStockLocationsModal product={selectedProduct} lang={isKh ? 'kh' : 'en'} isDark={document.documentElement.dataset.theme === 'dark' || document.documentElement.classList.contains('dark')} onClose={() => setSelectedProductKey(null)} />}
  </section>;
}
