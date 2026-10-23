// Explicit areas take precedence over legacy rack-code inference.
export function locationArea(location) {
  const area = String(location?.area || '').trim().toUpperCase();
  if (['STORE', 'STOCK_ROOM', 'WAREHOUSE'].includes(area)) return area;
  const code = String(location?.code || location?.fullCode || location?.locationCode || '').toUpperCase();
  if (code.startsWith('WH-')) return 'WAREHOUSE';
  return code.startsWith('SR-') || /^R\d+(?:[-_]|$)/.test(code) ? 'STOCK_ROOM' : 'STORE';
}
