import { useCallback, useEffect, useState } from 'react';
import { adminProductAPI, stockAPI } from '../api/api';
import { loadAllLocationStock } from '../utils/productLocationStock';

export function productsAtStockLocation(rows, catalog, code) {
  const clean = value => String(value || '').trim().toUpperCase();
  const totals = new Map();
  for (const row of rows) {
    if (clean(row.locationCode || row.locationFullCode) !== clean(code)) continue;
    const key = String(row.productId);
    const previous = totals.get(key);
    totals.set(key, { row, qty: (previous?.qty || 0) + Number(row.qty || 0) });
  }
  return [...totals.values()].filter(({qty}) => qty > 0).map(({row, qty}) => {
    const p = catalog.find(p => String(p.id) === String(row.productId));
    // Ledger identity is authoritative, including after a catalog reset/reimport.
    const name = p?.nameEn || p?.name || row.productNameEn || row.productSku;
    return { ...p, id: row.productId, sku: p?.sku || row.productSku, name, nameEn: typeof name === 'object' ? name.en : name,
      nameKm: p?.nameKm || row.productNameKm, barcode: p?.barcode || p?.barCode || row.productBarcode,
      unit: p?.unit || p?.uom || row.productUnit || 'UNIT', uom: p?.uom || p?.unit || row.productUnit || 'UNIT',
      imageUrl: p?.imageUrl || p?.image, price: p?.price ?? p?.basePrice ?? 0,
      stock: qty, stockQty: qty, onHand: qty, locationCode: row.locationCode };
  });
}

export function useLocationStock(locationKey) {
  const [state, setState] = useState({ rows: [], catalog: [], loading: true, error: '' });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    const events = ['stock_locations_updated', 'products_updated', 'stock_adjustment_updated', 'storage', 'focus'];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => events.forEach(event => window.removeEventListener(event, refresh));
  }, [refresh]);
  useEffect(() => {
    let active = true;
    setState(s => ({ ...s, loading: true, error: '' }));
    Promise.all([loadAllLocationStock(params => stockAPI.getOnHand(params)), adminProductAPI.getAll()])
      .then(([rows, response]) => {
        if (response?.success === false || !Array.isArray(response?.data)) throw new Error('Catalog unavailable');
        if (active) setState({ rows, catalog: response.data, loading: false, error: '' });
      }).catch(() => { if (active) setState({ rows: [], catalog: [], loading: false, error: 'Could not load current location stock. Please retry.' }); });
    return () => { active = false; };
  }, [locationKey, version]);
  const stockedProductsAt = useCallback(code => productsAtStockLocation(state.rows, state.catalog, code), [state.rows, state.catalog]);
  return { stockedProductsAt, stockRows: state.rows, catalog: state.catalog, stockError: state.error, stockLoading: state.loading, refreshStock: refresh };
}
