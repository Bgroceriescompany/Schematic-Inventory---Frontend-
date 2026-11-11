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

// Deductions use the movement ledger, rather than the legacy issue document API.
export async function loadReportMovements(getPage) {
  const rows = [];
  const seen = new Set();
  for (let page = 0; page < 10000; page++) {
    const response = await getPage({ page, size: 200 });
    const data = response?.data;
    const content = Array.isArray(data) ? data : data?.content;
    if (response?.success === false || !Array.isArray(content)) throw new Error('Could not load stock movements.');
    for (const row of content) {
      if (row.id != null && seen.has(String(row.id))) continue;
      if (row.id != null) seen.add(String(row.id));
      rows.push(row);
    }
    if (Array.isArray(data) || data.last === true ||
        (Number.isInteger(data.totalPages) && page + 1 >= data.totalPages) ||
        (!Number.isInteger(data.totalPages) && data.last !== false && content.length < 200)) return rows;
    if (!content.length) throw new Error('Incomplete stock movement history.');
  }
  throw new Error('Stock movement pagination did not finish.');
}

const operation = row => String(row.operationType || row.type || row.refillType || '').toUpperCase();
const isIssue = row => ['ISSUE', 'DAMAGE', 'DEDUCT'].includes(operation(row)) || String(row.refillType || '').startsWith('DEDUCT_');
const isTransfer = row => !isIssue(row) && !['WAREHOUSE_INBOUND', 'STOCKROOM_INBOUND', 'ASSIGN_PRODUCT'].includes(row.refillType) &&
  (['TRANSFER', 'REPLENISH', 'REFILL', 'PUTAWAY', 'STORE_SHELF_TRANSFER'].includes(operation(row)) || row.refillType === 'STORE_SHELF_TRANSFER');
const operator = row => row.staffName || row.operator || row.issuedBy || row.userId || row.author?.fullName || row.author?.username || 'Staff';

export function buildIssueDocuments(documents = [], movements = [], history = []) {
  const movementIds = new Set(movements.map(row => String(row.id)));
  const ledgerDocs = movements.filter(isIssue).map(row => ({
    id: row.id, movementId: row.id, code: row.refDoc || row.id,
    date: row.createdAt, issueType: row.reason || row.type, type: row.type,
    location: row.fromLocationCode, outlet: row.fromLocationArea,
    issuedBy: operator(row), note: row.reason, reference: row.refDoc, status: 'Issued',
    lines: [{ productId: row.productId, productSku: row.productSku, name: row.productName, qty: Math.abs(Number(row.qty) || 0) }],
  }));
  const cachedDocs = history.filter(row => isIssue(row) && !movementIds.has(String(row.movementId))).map(row => ({
    ...row, id: row.movementId || row.id, code: row.refDoc || row.movementId || row.id,
    date: row.timestamp || row.createdAt, issueType: row.reason || row.refillType || row.type,
    location: row.sourceLocation || row.locationCode, outlet: row.area,
    issuedBy: operator(row), note: row.notes || row.note, status: row.status || 'Issued',
    lines: [{ productId: row.productId, productSku: row.productSku, name: row.productName, qty: Math.abs(Number(row.quantity ?? row.quantityChange ?? row.qty) || 0) }],
  }));
  // A document may have several batch movements with the same reference.
  const grouped = new Map();
  for (const row of ledgerDocs) {
    if (grouped.has(row.code)) grouped.get(row.code).lines.push(...row.lines);
    else grouped.set(row.code, row);
  }
  return mergeStockDocuments(documents.map(row => ({ ...row,
    code: row.code || row.issueNumber || row.docNo,
    date: row.date || row.issuedAt || row.requestDate || row.createdAt,
    issueType: row.issueType || row.requestType || row.type,
    issuedBy: row.issuedBy || row.requestedBy, note: row.note || row.notes,
    location: row.location || row.fromLocationCode,
    lines: Array.isArray(row.lines) ? row.lines.map(line => ({ ...line,
      productId: line.productId || line.product?.id,
      name: line.name || line.productName, qty: line.qty ?? line.quantity ?? line.issuedQty ?? line.requestedQty,
    })) : row.lines,
  })), [...grouped.values(), ...cachedDocs]);
}

export function buildTransferActivity(movements = [], history = []) {
  const result = [];
  const seen = new Set();
  const transferMovements = movements.filter(isTransfer);
  const references = new Set(transferMovements.filter(row => row.refDoc).map(row => `${row.refDoc}:${row.productSku}`));
  for (const row of [...transferMovements.map(row => ({ ...row, movementId: row.id })), ...history.filter(row => isTransfer(row) && !references.has(`${row.refDoc || row.docCode}:${row.productSku}`))]) {
    const key = row.movementId || row.id;
    if (key != null && seen.has(String(key))) continue;
    if (key != null) seen.add(String(key));
    result.push({ ...row, timestamp: row.timestamp || row.createdAt,
      locationCode: row.toLocationCode || row.targetLocation || row.locationCode,
      sourceLocation: row.fromLocationCode || row.sourceLocation,
      quantityRefilled: Math.abs(Number(row.qty ?? row.quantityRefilled ?? row.quantity ?? row.quantityChange ?? row.qtyRefilled) || 0),
      staffName: operator(row), notes: row.notes || row.note || row.reason || row.content,
      status: row.status || 'Verified',
    });
  }
  return result;
}
