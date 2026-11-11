// Mirrors server stock-location boundaries. Server authorization is authoritative.
export const STOCK_AREA_NAMES = { RECEIVING: 'Receive Stage', WAREHOUSE: 'Warehouse', STOCK_ROOM: 'Stock Room', STORE: 'Main Store' };
const STANDARD_TRANSFER_ROUTES = [
  { id: 'stock_transfer_receiving_warehouse', from: 'RECEIVING', to: 'WAREHOUSE', name: 'Receive Stage → Warehouse' },
  { id: 'stock_transfer_warehouse_stock_room', from: 'WAREHOUSE', to: 'STOCK_ROOM', name: 'Warehouse → Stock Room' },
  { id: 'stock_transfer_stock_room_store', from: 'STOCK_ROOM', to: 'STORE', name: 'Stock Room → Main Store' },
];
export const TRANSFER_ROUTES = [
  ...STANDARD_TRANSFER_ROUTES.map((route, index) => ({ ...route, key: ['RCV_TO_WH', 'WH_TO_SR', 'SR_TO_STORE'][index] })),
  ...Object.keys(STOCK_AREA_NAMES).flatMap(from => Object.keys(STOCK_AREA_NAMES)
    .filter(to => !(from === 'RECEIVING' && to === 'RECEIVING') && !STANDARD_TRANSFER_ROUTES.some(route => route.from === from && route.to === to))
    .map(to => ({ id: `stock_transfer_${from.toLowerCase()}_${to.toLowerCase()}`, key: `${from}_TO_${to}`, from, to, name: `${STOCK_AREA_NAMES[from]} → ${STOCK_AREA_NAMES[to]}` }))),
];
export function canTransferStockAreas(user, from, to, permission) {
  const route = TRANSFER_ROUTES.find(route => route.from === from && route.to === to);
  if (!route || (permission && permission('stock', route.id) !== 'MODIFY')) return false;
  const role = String(typeof user === 'string' ? user : user?.role || '').trim().toUpperCase().replace(/^ROLE_/, '').replaceAll(' ', '_');
  if (['WAREHOUSE_STAFF', 'WAREHOUSE', 'WAREHOUSE_ONLY'].includes(role)) {
    return (from === 'RECEIVING' && to === 'WAREHOUSE') || (from === 'WAREHOUSE' && to === 'STOCK_ROOM');
  }
  if (role === 'STOCK_CONTROLLER') {
    return (from === 'WAREHOUSE' && to === 'STOCK_ROOM') || (from === 'STOCK_ROOM' && to === 'STORE');
  }
  return canManageStockLocation(user, from) && canManageStockLocation(user, to);
}
export function canManageStockLocation(user, area) {
  const role = String(typeof user === 'string' ? user : user?.role || '').trim().toUpperCase().replace(/^ROLE_/, '').replaceAll(' ', '_');
  const target = String(area || '').toUpperCase();
  if (['ADMIN', 'IT_DEV', 'STORE_MANAGER', 'SUPER_ADMIN', 'SUPERADMIN'].includes(role)) return true;
  if (['WAREHOUSE_STAFF', 'WAREHOUSE', 'WAREHOUSE_ONLY'].includes(role)) return target === 'WAREHOUSE';
  if (['STOCK_CONTROLLER', 'ASSISTANT_STORE_MANAGER', 'SHELF_STAFF'].includes(role)) return ['STORE', 'STOCK_ROOM'].includes(target);
  return false;
}

export function deductionArea(location) {
  if (typeof location === 'string') return location.toUpperCase();
  if (location?.id === 'loc-staging-rcv' || [location?.code, location?.fullCode].some(code => ['RECEIVING-STAGE', 'BG01-SR-RCV-A-B01-A'].includes(String(code || '').toUpperCase()))) return 'RECEIVING';
  return String(location?.area || '').toUpperCase();
}
export function canDeductStockLocation(user, location, permission) {
  const area = deductionArea(location);
  const role = String(typeof user === 'string' ? user : user?.role || '').trim().toUpperCase().replace(/^ROLE_/, '').replaceAll(' ', '_');
  const allowed = area === 'RECEIVING'
    ? ['STOCK_CONTROLLER', 'WAREHOUSE_STAFF', 'WAREHOUSE', 'WAREHOUSE_ONLY', 'ADMIN', 'IT_DEV', 'STORE_MANAGER', 'SUPER_ADMIN', 'SUPERADMIN'].includes(role)
    : canManageStockLocation(user, area);
  return allowed && (!permission || permission('stock', `stock_deduct_${area.toLowerCase()}`) === 'MODIFY');
}
