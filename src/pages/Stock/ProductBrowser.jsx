import React, { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, LayoutGrid, List, FolderTree, Check, Package, ChevronDown, RefreshCw, X } from 'lucide-react';
import { stockAPI } from '../../api/api';
import { loadAllLocationStock } from '../../utils/productLocationStock';
import './ProductBrowser.css';

const nameCollator = new Intl.Collator(undefined, { numeric: true });
const label = value => typeof value === 'object' && value ? value.en || value.name || value.label || '' : String(value ?? '');
export const productIdentity = p => String(p.id || p.code || p.sku || '');
export const productTitle = p => label(p.nameEn || p.name || p.description || p.sku || p.code);
const categoryOf = p => label(p.categoryName || p.categoryDesc || p.category) || 'Uncategorized';
const unitOf = p => label(p.uom || p.unit) || 'UNIT';
const barcodeOf = p => String(p.barcode || p.barCode || '');
const skuOf = p => String(p.sku || p.code || '');

export function filterBrowserProducts(products, { query = '', field = 'all', category = '', unit = '', availability = 'all', sort = 'name' }, balances) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return products.filter(p => {
    const values = { name: productTitle(p), sku: skuOf(p), barcode: barcodeOf(p) };
    const searchable = (field === 'all' ? Object.values(values).join(' ') : values[field] || '').toLocaleLowerCase();
    const qty = balances?.get(productIdentity(p));
    return words.every(word => searchable.includes(word)) && (!category || categoryOf(p) === category) && (!unit || unitOf(p) === unit) &&
      (availability === 'all' || (balances && (availability === 'available' ? qty > 0 : (qty ?? 0) === 0)));
  }).sort((a, b) => sort === 'quantity' && balances
    ? (balances.get(productIdentity(b)) || 0) - (balances.get(productIdentity(a)) || 0) || productTitle(a).localeCompare(productTitle(b))
    : nameCollator.compare(productTitle(a), productTitle(b)));
}

export default function ProductBrowser({ products = [], selectedProduct, selectedProducts = null, onSelect, sourceLocation, refreshVersion = 0, isDark = false, assignmentMode = false, operation = 'transfer' }) {
  const [expanded, setExpanded] = useState(!selectedProduct);
  const [query, setQuery] = useState('');
  const [field, setField] = useState('all');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('');
  const [availability, setAvailability] = useState('all');
  const [sort, setSort] = useState('name');
  const [view, setView] = useState('grid');
  const [advanced, setAdvanced] = useState(false);
  const [page, setPage] = useState(1);
  const [stock, setStock] = useState({ key: '', balances: null, error: '' });
  const [retry, setRetry] = useState(0);
  const sourceKey = String(sourceLocation?.id || sourceLocation?.code || sourceLocation?.fullCode || '');
  const requestKey = `${sourceKey}|${refreshVersion}|${retry}`;
  const balances = stock.key === requestKey ? stock.balances : null;
  const error = stock.key === requestKey ? stock.error : '';
  useEffect(() => {
    let active = true;
    if (!sourceKey) return;
    loadAllLocationStock(params => stockAPI.getOnHand({ ...params, locationId: sourceKey })).then(rows => {
      const next = new Map();
      for (const row of rows) {
        const qty = Number(row.qty);
        if (!Number.isSafeInteger(qty) || qty < 0) throw new Error('Invalid source balance');
        next.set(String(row.productId), (next.get(String(row.productId)) || 0) + qty);
      }
      if (active) setStock({ key: requestKey, balances: next, error: '' });
    }).catch(() => { if (active) setStock({ key: requestKey, balances: null, error: 'Source quantities are unavailable.' }); });
    return () => { active = false; };
  }, [requestKey]);
  useEffect(() => { setPage(1); }, [query, field, category, unit, availability, sort, sourceKey]);
  useEffect(() => { if (!selectedProduct) setExpanded(true); }, [selectedProduct]);
  const categories = useMemo(() => [...new Set(products.map(categoryOf))].sort(), [products]);
  const units = useMemo(() => [...new Set(products.map(unitOf))].sort(), [products]);
  const filtered = useMemo(() => filterBrowserProducts(products, { query, field, category, unit, availability, sort }, balances), [products, query, field, category, unit, availability, sort, balances]);
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * 12, currentPage * 12);
  const filterCount = [category, unit, availability !== 'all', field !== 'all'].filter(Boolean).length;
  const clear = () => { setQuery(''); setField('all'); setCategory(''); setUnit(''); setAvailability('all'); setSort('name'); };
  const select = p => { onSelect(p); if (!selectedProducts) setExpanded(false); };
  const isSelected = p => selectedProducts ? selectedProducts.some(item => productIdentity(item) === productIdentity(p)) : productIdentity(p) === (selectedProduct ? productIdentity(selectedProduct) : '');
  const quantity = p => balances ? `${balances.get(productIdentity(p)) || 0} ${unitOf(p)}` : '—';
  const thumbnail = p => <span className="pb-image">{p.imageUrl || p.image ? <img src={p.imageUrl || p.image} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.style.display = 'none'; }} /> : <Package size={24} />}</span>;
  const card = p => {
    const selected = isSelected(p);
    return <button type="button" key={productIdentity(p)} className={`pb-card ${selected ? 'is-selected' : ''}`} aria-pressed={selected} onClick={() => select(p)}>
      <span className="pb-card-top">{thumbnail(p)}<span className="pb-select-dot">{selected && <Check size={14} />}</span></span>
      <span className="pb-category">{categoryOf(p)}</span><strong>{productTitle(p)}</strong>
      <span className="pb-code">SKU {skuOf(p) || '—'}</span><span className="pb-code">Barcode {barcodeOf(p) || 'Not set'}</span>
      <span className="pb-card-bottom"><span>At source</span><b className={balances && balances.get(productIdentity(p)) > 0 ? 'pb-positive' : ''}>{quantity(p)}</b></span>
    </button>;
  };
  return <section className={`product-browser ${isDark ? 'pb-dark' : ''}`} aria-label={assignmentMode ? 'Assign product browser' : operation === 'deduct' ? 'Deduct product browser' : 'Transfer product browser'}>
    <div className="pb-heading"><span className="pb-heading-icon"><Package size={22}/></span><div><h3>{assignmentMode ? 'Choose a product to assign' : operation === 'deduct' ? 'Choose a product to deduct' : 'Choose a product to transfer'}</h3><p>{operation === 'deduct' ? 'Select one or more products stocked at the chosen location.' : 'Browse your catalog and select one or more products.'}</p></div><span className="pb-count">{products.length} products</span></div>
    {selectedProduct && !selectedProducts && <div className="pb-selection">{thumbnail(selectedProduct)}<div><span className="pb-positive"><Check size={13}/> Selected product</span><strong>{productTitle(selectedProduct)}</strong><small>{skuOf(selectedProduct)} · {barcodeOf(selectedProduct) || 'No barcode'} · {unitOf(selectedProduct)}</small></div><button type="button" className="pb-button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>{expanded ? 'Close browser' : 'Change product'}<ChevronDown size={15}/></button></div>}
    {selectedProducts && <div className="pb-results"><strong>{selectedProducts.length} selected</strong><button type="button" className="pb-button" onClick={() => visible.filter(p => !isSelected(p)).forEach(onSelect)}>Select this page</button></div>}
    {(expanded || selectedProducts) && <>
      <div className="pb-toolbar"><div className="pb-search"><input aria-label="Search products" placeholder="Search product name, SKU or barcode…" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (filtered.length === 1) select(filtered[0]); } }}/>{query && <button type="button" aria-label="Clear product search" onClick={() => setQuery('')}><X size={15}/></button>}</div><button type="button" className={`pb-button ${advanced ? 'is-active' : ''}`} aria-expanded={advanced} onClick={() => setAdvanced(v => !v)}><SlidersHorizontal size={16}/> Advanced filters {filterCount > 0 && <b>{filterCount}</b>}</button><div className="pb-views" role="group" aria-label="Product view">{[['grid', LayoutGrid, 'Grid'], ['table', List, 'Table'], ['tree', FolderTree, 'Category tree']].map(([key, Icon, title]) => <button type="button" key={key} title={title} aria-label={title} aria-pressed={view === key} className={view === key ? 'is-active' : ''} onClick={() => setView(key)}><Icon size={17}/></button>)}</div></div>
      {advanced && <div className="pb-filters"><label>Search by<select value={field} onChange={e => setField(e.target.value)}><option value="all">All fields</option><option value="name">Product name</option><option value="sku">SKU</option><option value="barcode">Barcode</option></select></label><label>Category<select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label><label>Unit<select value={unit} onChange={e => setUnit(e.target.value)}><option value="">All units</option>{units.map(u => <option key={u}>{u}</option>)}</select></label><label>Source stock<select value={availability} onChange={e => setAvailability(e.target.value)} disabled={!balances}><option value="all">All products</option><option value="available">Available at source</option><option value="empty">No stock at source</option></select></label><label>Sort by<select value={sort} onChange={e => setSort(e.target.value)}><option value="name">Name A–Z</option><option value="quantity" disabled={!balances}>Source quantity: high to low</option></select></label><button type="button" className="pb-button" onClick={clear}>Reset</button></div>}
      <div className="pb-results"><span><b>{filtered.length}</b> matching products</span><span>{sourceKey ? `Source: ${sourceLocation.code || sourceLocation.fullCode || sourceKey}` : 'Select a source location to see available stock'}</span></div>
      {sourceKey && !balances && <div className="pb-notice" role={error ? 'alert' : 'status'}>{error || 'Checking source quantities…'}{error && <button type="button" className="pb-button" onClick={() => setRetry(v => v + 1)}><RefreshCw size={14}/> Retry</button>}</div>}
      {!visible.length ? <div className="pb-empty"><strong>No matching products</strong><p>Try another name, barcode or filter.</p><button type="button" className="pb-button" onClick={clear}>Clear search & filters</button></div>
        : view === 'table' ? <div className="pb-table-wrap"><table><thead><tr><th>Product</th><th>SKU / Barcode</th><th>Category</th><th>Unit</th><th>At source</th><th></th></tr></thead><tbody>{visible.map(p => <tr key={productIdentity(p)} className={isSelected(p) ? 'is-selected' : ''}><td><div className="pb-table-product">{thumbnail(p)}<strong>{productTitle(p)}</strong></div></td><td><span className="pb-code">{skuOf(p)}</span><span className="pb-code">{barcodeOf(p) || 'No barcode'}</span></td><td>{categoryOf(p)}</td><td>{unitOf(p)}</td><td>{quantity(p)}</td><td><button type="button" className="pb-button" onClick={() => select(p)} aria-label={`${isSelected(p) ? 'Remove' : 'Select'} ${productTitle(p)}`} aria-pressed={isSelected(p)}>{isSelected(p) ? 'Selected ✓' : 'Select'}</button></td></tr>)}</tbody></table></div>
        : view === 'tree' ? <div className="pb-tree">{[...new Set(visible.map(categoryOf))].map(c => <details open key={c}><summary><FolderTree size={17}/>{c}<span>{filtered.filter(p => categoryOf(p) === c).length}</span></summary><div className="pb-grid">{visible.filter(p => categoryOf(p) === c).map(card)}</div></details>)}</div>
        : <div className="pb-grid">{visible.map(card)}</div>}
      <div className="pb-footer"><span>Showing {filtered.length ? (currentPage - 1) * 12 + 1 : 0}–{Math.min(currentPage * 12, filtered.length)} of {filtered.length}</span><div><button type="button" className="pb-button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span>{currentPage} / {pages}</span><button type="button" className="pb-button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button></div></div>
    </>}
  </section>;
}
