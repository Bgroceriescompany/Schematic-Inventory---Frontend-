import React, { useState, useRef, useEffect } from 'react';
import ProductBrowser, { productTitle } from './ProductBrowser';
import ProductPicture from '../../components/ProductPicture';
import { CameraBarcodeScannerModal } from '../../components/CameraBarcodeScannerModal';
import { useRoles } from '../../mapping/roles';
import { useLocationStock } from '../../hooks/useLocationStock';
import { canDeductStockLocation, deductionArea, STOCK_AREA_NAMES } from '../../utils/stockLocationAccess';
import { deductionStockAt } from '../../utils/deductionSelection';
import { executeLocationDeductionBatch } from '../../services/locationDeduction';
import { stockAPI } from '../../api/api';
import { compressProofImage, createAuditPost, safeSaveRefillHistory, getAuditAuthor } from '../../services/auditService';
import './StockMovementEditor.css';
import './DeductLocationSection.css';

export default function DeductLocationSection({ products = [], locations = [], user, isDark, reasons = [] }) {
  const { getRolePermission } = useRoles();
  const allowed = location => canDeductStockLocation(user, location, (module, feature) => getRolePermission(user?.role, module, feature));
  const { stockRows, stockLoading, stockError, refreshStock } = useLocationStock();
  const [items, setItems] = useState([]);
  const [source, setSource] = useState(null);
  const [productScrollRequest, setProductScrollRequest] = useState(0);
  const productSectionRef = useRef(null);
  useEffect(() => {
    if (!productScrollRequest) return;
    productSectionRef.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }, [productScrollRequest]);
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('ALL');
  const [locationPage, setLocationPage] = useState(1);
  const [scanner, setScanner] = useState(false);
  const [reason, setReason] = useState(reasons[0]?.id || 'OTHER');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const guard = useRef(false), retry = useRef(null);
  const selectedProducts = items.map(item => products.find(product => String(product.id) === item.id)).filter(Boolean);
  const matching = locations.filter(location => allowed(location) && String(location.status || 'ACTIVE').toUpperCase() !== 'INACTIVE');
  const filtered = matching.filter(location => (area === 'ALL' || deductionArea(location) === area) && [location.code, location.fullCode, deductionArea(location), STOCK_AREA_NAMES[deductionArea(location)]].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const locationPages = Math.max(1, Math.ceil(filtered.length / 9));
  const currentLocationPage = Math.min(locationPage, locationPages);
  const locationStart = (currentLocationPage - 1) * 9;
  const visibleLocations = filtered.slice(locationStart, locationStart + 9);
  const sourceProducts = source && !stockLoading && !stockError ? products.filter(product => deductionStockAt(stockRows, source, product.id) > 0) : [];
  const valid = !stockLoading && !stockError && source && allowed(source) && items.length > 0 && items.length <= 200 && selectedProducts.length === items.length && items.every(item => Number.isSafeInteger(Number(item.qty)) && Number(item.qty) > 0 && Number(item.qty) <= deductionStockAt(stockRows, source, item.id));
  useEffect(() => { if (!stockLoading && source && !matching.some(location => String(location.id) === String(source.id))) { setSource(null); setConfirming(false); } }, [stockRows, items.map(item => item.id).join('|'), stockLoading]);
  const toggleProduct = product => {
    if (busy || !source || stockLoading || stockError || !allowed(source) || deductionStockAt(stockRows, source, product.id) <= 0) return;
    const id = String(product.id);
    setItems(previous => previous.some(item => item.id === id) ? previous.filter(item => item.id !== id) : previous.length < 200 ? [...previous, { id, qty: 1 }] : previous);
    setConfirming(false); setMessage('');
  };
  const chooseLocation = location => { if (busy) return; if (source?.id !== location?.id) { setItems([]); retry.current = null; } setSource(location); if (location) setProductScrollRequest(value => value + 1); setQuery(''); setLocationPage(1); setConfirming(false); setMessage(''); };
  const submit = async () => {
    if (guard.current || !valid || photoLoading) return;
    guard.current = true; setBusy(true); setMessage('');
    const reasonLabel = reasons.find(value => value.id === reason)?.labelEn || reason;
    const writeOff = ['DAMAGE_WRITE_OFF', 'EXPIRED_WRITE_OFF'].includes(reason);
    const draft = items.map(item => ({ productId: item.id, locationId: String(source.id || source.code), qty: Number(item.qty), reason: reasonLabel + (notes.trim() ? ': ' + notes.trim() : ''), userId: user?.username, photoProofUrl: photo }));
    const signature = JSON.stringify({ draft, writeOff });
    if (retry.current?.signature !== signature) retry.current = { signature, reference: `DED-${crypto.randomUUID()}` };
    const reference = retry.current.reference;
    try {
      const movements = await executeLocationDeductionBatch(draft.map(item => ({ ...item, refDoc: reference })), { getOnHand: stockAPI.getOnHand, checkStock: !retry.current.attempted, submit: data => { retry.current.attempted = true; return stockAPI.deductBatch(data, writeOff); } });
      const records = movements.map(movement => {
        const product = products.find(product => String(product.id) === String(movement.productId));
        return { id: movement.id, movementId: movement.id, operationType: 'DEDUCT', type: 'DEDUCT', refillType: `DEDUCT_${reason}`, productId: movement.productId,
          productImage: product?.imageUrl || product?.image, unit: product?.uom || product?.unit || 'UNIT', author: getAuditAuthor(user), operator: user?.fullName || user?.username,
          stockBefore: deductionStockAt(stockRows, source, movement.productId), stockAfter: deductionStockAt(stockRows, source, movement.productId) - Number(movement.qty),
          productSku: product?.sku || product?.code || movement.productSku, productName: product ? productTitle(product) : movement.productName,
          quantity: -Number(movement.qty), quantityRefilled: -Number(movement.qty), locationCode: source.code || source.fullCode,
          area: deductionArea(source), timestamp: new Date().toISOString(), staffName: user?.fullName || user?.username, refDoc: reference, notes: reasonLabel, photoProof: photo };
      });
      // Stock is committed. A local history failure must never invite a duplicate stock submission.
      let historyWarning = false;
      try {
        let previous = []; try { previous = JSON.parse(localStorage.getItem('bgs_add_product_refill_history') || '[]'); } catch {}
        safeSaveRefillHistory([...records, ...(Array.isArray(previous) ? previous : [])]);
        for (const record of records) await createAuditPost({ ...record, quantityChange: record.quantity, quantityBefore: record.stockBefore, quantityAfter: record.stockAfter, reason: reasonLabel, note: notes.trim(), status: 'VERIFIED' }, user);
      } catch { historyWarning = true; }
      setItems([]); setConfirming(false); setNotes(''); setPhoto(null); retry.current = null;
      setVersion(value => value + 1); refreshStock();
      window.dispatchEvent(new CustomEvent('products_updated')); window.dispatchEvent(new CustomEvent('refill_history_updated'));
      setMessage(`${records.length} products deducted successfully from ${source.code || source.fullCode}. Reference: ${reference}.${historyWarning ? ' Stock saved; local history could not be refreshed.' : ''}`);
    } catch (error) { setMessage(error.message || 'Deduction failed. No success was confirmed.'); }
    finally { guard.current = false; setBusy(false); }
  };
  const nextStep = !source ? 'Choose a location code to begin' : !items.length ? 'Select products stocked at this location' : !valid ? 'Check the deduction quantities' : 'Ready to review your deduction';
  return <fieldset disabled={busy} className={`deduct-editor ${isDark ? 'is-dark' : ''}`}>
    <div className="deduct-intro"><h2>Deduct products by location</h2><p>Choose a location code, select products stocked there, then enter the quantity to deduct for each. All lines are saved together.</p></div>
    <ol className="deduct-steps" aria-label="Deduction progress">{['Choose location', 'Select products', 'Enter quantities', 'Review deduction'].map((label, index) => <li key={label} className={(index === 0 ? !!source : index === 1 ? items.length > 0 : index === 2 ? !!valid : confirming) ? 'complete' : ''}><span>{index + 1}</span>{label}</li>)}</ol>
    <section className="deduct-panel deduct-location-panel" aria-labelledby="deduct-source-heading">
      <div className="deduct-row"><div><h3 id="deduct-source-heading">1. Choose a location code</h3><p>Select Stock Room, Main Store, Warehouse or Receive Stage, then choose a location code. Changing location clears your product selection.</p></div>{source && <span className="deduct-location-selected">Location selected</span>}</div>
      <div className="deduct-area-tabs" role="group" aria-label="Location area">{[['ALL', 'All locations'], ...Object.entries(STOCK_AREA_NAMES)].map(([key, label]) => <button type="button" key={key} data-area={key} aria-pressed={area === key} onClick={() => { setArea(key); setLocationPage(1); }}>{label}</button>)}</div>
      <div className="deduct-source-controls"><label className="deduct-location-search"><span>Find a location code</span><input aria-label="Search deduction location" placeholder="Type a code, e.g. R1-G3-S4…" value={query} onChange={event => { setQuery(event.target.value); setLocationPage(1); }}/></label>
      <button type="button" disabled={stockLoading || !!stockError} onClick={() => setScanner(true)}>Scan code</button></div>
      {stockLoading ? <p role="status">Checking available stock…</p> : !stockError && <>
      <div className="deduct-location-results"><span>{filtered.length} permitted locations</span>{query && <button type="button" onClick={() => { setQuery(''); setLocationPage(1); }}>Clear search</button>}</div>
      {source && <div className="deduct-current-source"><span>Deducting from <strong>{source.code || source.fullCode}</strong></span><button type="button" onClick={() => chooseLocation(null)}>Change location</button></div>}
      <div className="deduct-location-grid">{visibleLocations.map(location => <button type="button" key={location.id} className="deduct-location-card" data-area={deductionArea(location)} aria-label={'Deduct from ' + (location.code || location.fullCode)} aria-pressed={source?.id === location.id} onClick={() => chooseLocation(location)}>
        <span className="deduct-location-area">{deductionArea(location).replaceAll('_', ' ')}<span>{source?.id === location.id ? '✓ Selected' : 'Select →'}</span></span><strong>{location.code || location.fullCode}</strong>
        <span className="deduct-location-stock"><span>Products in stock<b>{stockLoading ? '…' : products.filter(product => deductionStockAt(stockRows, location, product.id) > 0).length}</b></span></span>
      </button>)}</div>
      {filtered.length > 0 && <nav className="deduct-location-pagination" aria-label="Location pages"><span aria-live="polite">Showing {locationStart + 1}–{Math.min(locationStart + 9, filtered.length)} of {filtered.length} locations</span><div><button type="button" disabled={currentLocationPage === 1} onClick={() => setLocationPage(currentLocationPage - 1)}>Previous</button><span>Page {currentLocationPage} of {locationPages}</span><button type="button" disabled={currentLocationPage === locationPages} onClick={() => setLocationPage(currentLocationPage + 1)}>Next</button></div></nav>}
      {!filtered.length && <div className="deduct-empty"><strong>{matching.length ? 'No location matches your search' : 'No permitted locations in this area'}</strong><p>{matching.length ? 'Try a shorter location code or clear the search.' : 'Choose another area or check your deduction permissions in Role Management.'}</p></div>}
      </>}
      {stockError && <p role="alert">{stockError} <button type="button" onClick={refreshStock}>Retry</button></p>}
    </section>
    {source ? <section ref={productSectionRef} className="deduct-product-section" aria-label="Products at selected location"><h3 className="deduct-products-heading">2. Select products at {source.code || source.fullCode}</h3>{stockLoading ? <p role="status">Loading products at this location…</p> : stockError ? <p role="alert">{stockError}</p> : sourceProducts.length ? <ProductBrowser key={source.id} products={sourceProducts} selectedProducts={selectedProducts} sourceLocation={source} refreshVersion={version} onSelect={toggleProduct} operation="deduct" isDark={isDark}/> : <div className="deduct-empty"><strong>No products in stock at this location</strong><p>Choose another location code to deduct stock.</p></div>}</section> : <div className="deduct-empty"><strong>Choose a location above to see its products</strong><p>You can select multiple products from that location.</p></div>}
    {items.length > 0 && <section className="deduct-panel transfer-selection"><div className="deduct-row"><h3>3. Quantities to deduct ({items.length})</h3><button type="button" onClick={() => { setItems([]); setConfirming(false); }}>Clear selection</button></div>
      <div className="deduct-table-scroll"><table className="transfer-selection-table"><thead><tr><th>Product</th><th>At source</th><th>Deduct quantity</th><th>Stock after</th><th>Action</th></tr></thead><tbody>{items.map(item => {
        const product = products.find(product => String(product.id) === item.id), available = source ? deductionStockAt(stockRows, source, item.id) : null;
        const invalid = !Number.isSafeInteger(Number(item.qty)) || Number(item.qty) <= 0 || (available != null && Number(item.qty) > available);
        return <tr key={item.id}><td><div className="deduct-product"><ProductPicture src={product?.imageUrl || product?.image} name={product ? productTitle(product) : item.id}/><div>{product ? productTitle(product) : item.id}<small>{product?.sku || product?.code} · {product?.uom || product?.unit || 'UNIT'}</small></div></div></td>
          <td>{stockLoading ? '…' : available ?? '—'}</td><td><input className="transfer-selection-qty" type="number" min="1" step="1" max={available ?? undefined} aria-label={`Deduct quantity for ${item.id}`} aria-invalid={invalid} value={item.qty} onChange={event => { setItems(previous => previous.map(row => row.id === item.id ? { ...row, qty: event.target.value } : row)); setConfirming(false); }}/>{invalid && <small className="deduct-error">Enter 1–{available ?? 'available stock'} units</small>}</td>
          <td>{available != null && !invalid ? available - Number(item.qty) : '—'}</td><td><button type="button" aria-label={`Remove ${item.id}`} onClick={() => toggleProduct(product || { id: item.id })}>Remove</button></td></tr>;
      })}</tbody></table></div></section>}
    <section className="deduct-panel"><h3>Deduction details</h3><p>Choose why this stock is being removed.</p><div className="deduct-details"><label>Reason<select value={reason} onChange={event => { setReason(event.target.value); setConfirming(false); }}>{reasons.map(value => <option key={value.id} value={value.id}>{value.labelEn}</option>)}</select></label>
      <details className="deduct-optional"><summary>Add notes or photo proof <span>Optional</span></summary><div className="deduct-details"><label>Notes<textarea value={notes} onChange={event => { setNotes(event.target.value); setConfirming(false); }} placeholder="Optional explanation or reference"/></label>
      <label>Photo proof (optional)<input type="file" accept="image/*" disabled={photoLoading} onChange={async event => { const file = event.target.files?.[0]; if (!file) return; setPhotoLoading(true); try { setPhoto(await compressProofImage(file)); } catch { setMessage('Could not load the photo.'); } finally { setPhotoLoading(false); } }}/></label>
      {photo && <div><img className="deduct-proof" src={photo} alt="Deduction proof"/><button type="button" onClick={() => setPhoto(null)}>Remove photo</button></div>}
    </div></details></div></section>
    {message && <p role="status" className="deduct-message">{message}</p>}
    <div className="deduct-review-bar"><div><strong>{items.length} products selected</strong><p>{nextStep}</p></div>{!confirming ? <button className="deduct-submit" type="button" disabled={!valid || busy || photoLoading} onClick={() => setConfirming(true)}>Review deduction · {items.length} products</button> : <section className="deduct-confirm" role="region" aria-label="Confirm deduction"><h3>Confirm deduction from {source?.code || source?.fullCode}</h3><p>{reasons.find(value => value.id === reason)?.labelEn}</p><ul>{items.map(item => <li key={item.id}>{products.find(product => String(product.id) === item.id) ? productTitle(products.find(product => String(product.id) === item.id)) : item.id} — <strong>−{item.qty}</strong></li>)}</ul><p>This removes stock from the selected location. No destination stock is added.</p><div className="deduct-row"><button type="button" onClick={() => setConfirming(false)}>Back to edit</button><button className="deduct-submit" type="button" disabled={!valid || busy || photoLoading} onClick={submit}>{busy ? 'Saving deduction…' : `Confirm deduction of ${items.length} products`}</button></div></section>}
    </div>
    {scanner && <CameraBarcodeScannerModal isOpen={scanner} onClose={() => setScanner(false)} onScan={code => { setScanner(false); const location = matching.find(location => [location.code, location.fullCode, location.barcode].some(value => String(value || '').trim().toUpperCase() === String(code).trim().toUpperCase())); if (location) chooseLocation(location); else setMessage('That location is not permitted or is unavailable.'); }}/>}
  </fieldset>;
}
