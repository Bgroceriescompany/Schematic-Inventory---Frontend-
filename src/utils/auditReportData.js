// Keep batch-level ledger records, without counting their browser copies again.
export function mergeAuditRecords(records) {
  const referenceKey = row => row.reference && row.productSku && row.productSku !== '—'
    ? `${row.reference}:${row.productSku}` : '';
  const ledgerReferences = new Set(records.filter(row => row.sourceChannel === 'Stock Ledger').map(referenceKey).filter(Boolean));
  const details = new Map();
  for (const row of records) {
    const key = referenceKey(row);
    if (row.sourceChannel !== 'Stock Ledger' && key && ledgerReferences.has(key)) details.set(key, row);
  }
  const seen = new Set();
  return records.flatMap(row => {
    const key = referenceKey(row);
    if (row.sourceChannel !== 'Stock Ledger' && key && ledgerReferences.has(key)) return [];
    const id = String(row.id);
    if (seen.has(id)) return [];
    seen.add(id);
    const detail = row.sourceChannel === 'Stock Ledger' ? details.get(key) : null;
    return [{ ...row, ...(detail ? {
      photo: detail.photo || row.photo,
      operator: detail.operator || row.operator,
      verified: detail.verified || row.verified,
      verificationBadge: detail.verificationBadge || row.verificationBadge,
    } : {}) }];
  });
}
