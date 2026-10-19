import { buildProductLocationIndex, getProductLocationRows, sumLocationStock } from './productLocationStock';

// Preserve every catalog product; use the same ledger totals as Stock's All Products.
export function inventoryCatalog(products, stock) {
  const index = buildProductLocationIndex(stock || []);
  return products.map(product => {
    const rows = getProductLocationRows(product, index).filter(row => !row.assignmentOnly);
    return { ...product, onHand: stock && rows.length ? sumLocationStock(rows) : Number(product.onHand ?? product.stock ?? 0) || 0 };
  });
}

export function mergeStockDocuments(remote = [], local = []) {
  const result = [];
  const seenIds = new Set();
  const seenCodes = new Set();
  for (const doc of [...remote, ...local]) {
    if (!doc || typeof doc !== 'object') continue;
    const id = doc.id == null ? '' : String(doc.id);
    const code = String(doc.code || doc.docNo || '').trim();
    if ((id && seenIds.has(id)) || (code && seenCodes.has(code))) continue;
    if (id) seenIds.add(id);
    if (code) seenCodes.add(code);
    const lines = Array.isArray(doc.lines) ? doc.lines : Array.isArray(doc.posted) ? doc.posted : doc.productId ? [doc] : [];
    result.push({ ...doc, code, date: doc.date || doc.createdAt, lines: lines.map(line => ({ ...line, name: line.name || line.nameSnapshot, qty: line.qty ?? line.quantity })) });
  }
  return result;
}

export function readStockHistory(section) {
  try { const data = JSON.parse(localStorage.getItem('bgs-stock-ledger-' + section) || '[]'); return Array.isArray(data) ? data : []; }
  catch { return []; }
}
