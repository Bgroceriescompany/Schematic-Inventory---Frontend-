import { reportTimestamp } from './reportDateRange.js';

const refillTypes = new Set(['REFILL', 'TRANSFER', 'REPLENISH', 'PUTAWAY', 'STORE_SHELF_TRANSFER']);
const normalize = (row, ledger = false) => {
  const operation = String(row.operationType || row.type || 'STOCK_AUDIT').toUpperCase();
  const deduction = ['DEDUCT', 'ISSUE', 'DAMAGE', 'SALE'].includes(operation);
  const quantity = Number(row.quantityChange ?? row.qty ?? row.quantity ?? (row.quantityAfter - row.quantityBefore)) || 0;
  return {
    ...row,
    id: row.backendId || row.movementId || row.id,
    createdAt: reportTimestamp(row),
    operation,
    type: refillTypes.has(operation) ? 'REFILL' : operation,
    quantityChange: deduction ? -Math.abs(quantity) : quantity,
    locationCode: row.toLocationCode || row.locationCode || row.fromLocationCode,
    reference: row.refDoc || row.docCode,
    ledger,
    author: {
      ...row.author,
      fullName: row.authorFullName || row.author?.fullName || row.staffName || row.operator || row.userId || row.authorUsername || row.author?.username || 'Unknown',
      username: row.authorUsername || row.author?.username,
      role: row.authorRole || row.author?.role,
      avatarBg: row.authorAvatarBg || row.author?.avatarBg || '#10b981',
    },
    likes: row.likes || [], comments: row.comments || [], tags: row.tags || [],
  };
};

export function buildDashboardActivity(localPosts = [], savedPosts = [], movements = []) {
  const ledger = movements.map(row => normalize(row, true));
  const referenceKey = row => row.reference && row.productSku ? `${row.reference}:${row.productSku}` : '';
  const ledgerReferences = new Set(ledger.map(referenceKey).filter(Boolean));
  const rows = [...localPosts.map(row => normalize(row)), ...savedPosts.map(row => normalize(row)), ...ledger];
  const result = new Map();
  for (const row of rows) {
    if (!row.ledger && ledgerReferences.has(referenceKey(row))) continue;
    const key = String(row.id);
    const previous = result.get(key);
    // Preserve local photos/interaction details, with saved timestamps authoritative.
    result.set(key, previous ? { ...previous, ...row, author: { ...previous.author, ...row.author } } : row);
  }
  return [...result.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
