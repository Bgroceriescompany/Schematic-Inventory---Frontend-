// Every route rendered by Stock.jsx is explicitly classified. Unknown routes fail closed.
export const STOCK_ROUTE_PERMISSIONS = {
  '/': ['hub'], '/admin': ['hub'], '/admin/stock': ['hub'], '/admin/products': ['hub'],
  '/admin/products/all': ['stock', 'stock_catalog_view'], '/admin/stocks/all': ['stock', 'stock_catalog_view'],
  '/admin/products/add': ['stock', 'stock_product_add', 'MODIFY'],
  '/admin/products/manage': ['stock', 'stock_product_edit'], '/admin/products/edit': ['stock', 'stock_product_edit', 'MODIFY'],
  '/admin/products/groups': ['stock', 'stock_product_groups'], '/admin/products/categories': ['stock', 'stock_categories'],
  '/admin/products/brands': ['stock', 'stock_brands'], '/admin/products/units': ['stock', 'stock_uom'],
  '/admin/products/location-codes': ['locations'], '/admin/products/locations': ['locations'], '/admin/locations': ['locations'],
  '/admin/products/location-codes/main-store': ['store_locations', 'store_locations_view'],
  '/admin/products/location-codes/stock-room': ['stockroom_locations', 'stockroom_locations_view'],
  '/admin/products/location-codes/warehouse': ['warehouse_locations', 'warehouse_locations_view'],
  '/admin/products/receive-products': ['stock', 'stock_adjustment'],
  '/admin/products/issue-products': ['stock', 'stock_adjustment'],
  '/admin/products/adjustment-products': ['stock', 'stock_adjustment'],
  '/admin/products/products-quantities': ['stock', 'stock_quantities'],
  '/admin/products/print-label': ['labels', 'labels_view'],
  '/admin/products/products-scale': ['stock', 'stock_scale'],
  '/admin/products/serial-information': ['stock', 'stock_serial_info'],
  '/admin/products/add-product-refill-location': ['stock', 'stock_refill_mgmt'],
  '/admin/products/refill-location-code': ['stock', 'stock_refill_mgmt'],
  '/admin/stock/refill-location': ['stock', 'stock_refill_mgmt'],
  '/admin/products/stock-transfer': ['stock', 'stock_refill_mgmt'],
  '/admin/stock/transfer': ['stock', 'stock_refill_mgmt'],
  '/admin/products/refill-audit-report': ['stock', 'stock_refill_audit'],
  '/admin/stock/refill-audit-report': ['stock', 'stock_refill_audit'],
  '/admin/stock/audit-report': ['stock', 'stock_refill_audit'],
  '/refill-mapping': ['mapping', 'mapping_view'],
  '/admin/stock/fixtures': ['stock', 'stock_fixtures'], '/admin/products/fixtures': ['stock', 'stock_fixtures'],
  '/admin/stock/alias-resolver': ['stock', 'stock_alias_resolver'], '/admin/products/alias-resolver': ['stock', 'stock_alias_resolver'],
};

export const AREA_MODULES = { STORE: 'store_locations', STOCK_ROOM: 'stockroom_locations', WAREHOUSE: 'warehouse_locations' };
export function canOpenStockRoute(path, permission) {
  const rule = STOCK_ROUTE_PERMISSIONS[path.replace(/\/$/, '') || '/'];
  if (!rule) return false;
  const [module, feature, minimum] = rule;
  const locations = () => Object.values(AREA_MODULES).some((id) => permission(id, `${id}_view`) !== 'NO_ACCESS');
  if (module === 'hub') return permission('stock') !== 'NO_ACCESS' || locations();
  if (module === 'locations') return locations();
  const level = permission(module, feature);
  return minimum === 'MODIFY' ? level === 'MODIFY' : level === 'READ' || level === 'MODIFY';
}
