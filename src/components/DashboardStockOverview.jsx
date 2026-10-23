import React, { useMemo, useState } from 'react';
import { Store, Warehouse, Boxes, ArrowRight, RefreshCw } from 'lucide-react';
import ProductPicture from './ProductPicture';
import { groupDashboardProducts, stockAreaTotals } from '../utils/dashboardStock';
import { AREA_LABELS } from '../utils/stockReport';

const icons = { STORE: Store, STOCK_ROOM: Boxes, WAREHOUSE: Warehouse };
export default function DashboardStockOverview({ rows, loading, error, onRefresh, onReports, isKh }) {
  const [query, setQuery] = useState('');
  const totals = useMemo(() => stockAreaTotals(rows), [rows]);
  const products = useMemo(() => groupDashboardProducts(rows), [rows]);
  const matched = products.filter(p => `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(query.toLowerCase().trim()));
  const max = Math.max(1, ...totals.map(a => a.qty));
  const n = value => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return <section className="dashboard-stock-overview" aria-label="Stock overview">
    <div className="dashboard-stock-heading"><div><span className="dashboard-eyebrow">{isKh ? 'ស្តុកតាមទីតាំង' : 'YOUR STOCK AT A GLANCE'}</span><h2>{isKh ? 'ហាង និងឃ្លាំង' : 'One view. Three stock areas.'}</h2><p>{isKh ? 'សមតុល្យស្តុកដែលបានកត់ត្រាតាមទីតាំង' : 'Recorded location balances, with product pictures for quick recognition.'}</p></div>
      <div className="dashboard-stock-actions"><button className="btn ghost" onClick={onRefresh} disabled={loading}><RefreshCw size={15}/> {isKh ? 'ទាញយកឡើងវិញ' : 'Refresh'}</button><button className="btn primary" onClick={onReports}>{isKh ? 'របាយការណ៍' : 'Open reports'} <ArrowRight size={15}/></button></div>
    </div>
    {loading ? <p role="status">Loading current stock…</p> : error ? <p className="dashboard-stock-error" role="alert">{error}</p> : <>
      <div className="dashboard-area-grid">{totals.map(({ area, qty, products: count }) => { const Icon = icons[area]; return <article className={`dashboard-area-card ${area.toLowerCase()}`} key={area}>
        <div className="dashboard-area-title"><span className="dashboard-area-icon"><Icon size={24}/></span><h3>{isKh ? ({ STORE: 'ហាងសំខាន់', STOCK_ROOM: 'ឃ្លាំងស្តុក', WAREHOUSE: 'ឃ្លាំង' }[area]) : AREA_LABELS[area]}</h3></div>
        <strong>{n(qty)} <small>{isKh ? 'ឯកតា' : 'units'}</small></strong><p>{count} {isKh ? 'មុខទំនិញមានស្តុក' : 'products with stock'}</p>
        <div className="dashboard-area-bar" aria-hidden="true"><span style={{ width: `${Math.max(0, qty) / max * 100}%` }}/></div>
      </article>; })}</div>
      <div className="dashboard-stock-heading gallery-heading"><div><h3>{isKh ? 'រូបភាពទំនិញ' : 'Product stock gallery'}</h3><p>Search your stock · Select a picture to enlarge · Quantities include all batches.</p></div><input aria-label="Search stock gallery" placeholder="Search name, SKU or barcode" value={query} onChange={e => setQuery(e.target.value)} /></div>
      {!matched.length ? <p className="dashboard-stock-empty">{query ? 'No products match your search.' : 'No location stock has been recorded yet.'}</p> : <div className="dashboard-product-grid">{matched.slice(0, 6).map(p => <article className="dashboard-product-card" key={p.productKey}>
        <ProductPicture src={p.imageUrl} name={p.name} large/><div><small>{p.sku}</small><h4>{p.name}</h4><strong>{n(p.total)} <small>{p.unit}</small></strong><div className="dashboard-product-areas">{Object.entries(p.areas).map(([area, qty]) => <span key={area}>{AREA_LABELS[area] || area}: <b>{n(qty)}</b></span>)}</div></div>
      </article>)}</div>}
      {matched.length > 6 && <p className="dashboard-gallery-note">Showing 6 of {matched.length} products. Open Reports for the complete list and Excel export.</p>}
    </>}
  </section>;
}
