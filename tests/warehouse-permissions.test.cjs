const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function load(file) {
  const module = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src', file)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module, exports: module.exports, console });
  return module.exports;
}
const { STOCK_ROUTE_PERMISSIONS, canOpenStockRoute } = load('data/stockRoutePermissions.js');
const { STORE_MODULES, createDefaultPermissions } = load('data/rolePrivilegesData.js');

test('warehouse-only role can open its code page and containers, no other Stock routes', () => {
  const p = createDefaultPermissions('WAREHOUSE_ONLY');
  const permission = (module, feature) => feature ? p.features[feature] || 'NO_ACCESS' : p.modules[module] || 'NO_ACCESS';
  const allowed = new Set(['/', '/admin', '/admin/stock', '/admin/products', '/admin/products/location-codes', '/admin/products/locations', '/admin/locations', '/admin/products/location-codes/warehouse']);
  for (const route of Object.keys(STOCK_ROUTE_PERMISSIONS)) assert.equal(canOpenStockRoute(route, permission), allowed.has(route), route);
  assert.equal(canOpenStockRoute('/unknown-feature', permission), false);
});
test('every rendered Stock route and permission identifier is classified', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/pages/Stock/Stock.jsx'), 'utf8');
  for (const [, route] of source.matchAll(/<Route path="([^"]+)"/g)) {
    if (route !== '*') assert.ok(STOCK_ROUTE_PERMISSIONS[route], route);
  }
  for (const [module, feature] of Object.values(STOCK_ROUTE_PERMISSIONS)) {
    if (['hub', 'locations'].includes(module)) continue;
    const definition = STORE_MODULES.find(m => m.id === module);
    assert.ok(definition?.features.some(f => f.id === feature), `${module}/${feature}`);
  }
});
test('explicit no-access defeats a module grant and read access cannot open create routes', () => {
  const p = (module, feature) => feature === 'stock_product_add' ? 'READ' : feature === 'stock_product_edit' ? 'NO_ACCESS' : 'MODIFY';
  assert.equal(canOpenStockRoute('/admin/products/manage', p), false);
  assert.equal(canOpenStockRoute('/admin/products/add', p), false);
  assert.equal(canOpenStockRoute('/admin/products/all', p), true);
});
test('cross-area changes are rejected before any record is saved', async () => {
  const { saveLinkedLocation } = load('services/locationAssignment.js');
  const calls = [];
  const api = { create: async data => { calls.push(data); return { data }; }, update: async (id, data) => { calls.push(data); return { data }; } };
  const records = [{ id: 'wh', code: 'WH1', area: 'WAREHOUSE' }, { id: 'sr', code: 'SR1', area: 'STOCK_ROOM' }];
  const warehouseOnly = (area, action) => area === 'WAREHOUSE' && action !== 'link';
  await assert.rejects(saveLinkedLocation({ ...records[0], linkedStockRoom: 'SR1' }, records, api, warehouseOnly), /both areas/);
  assert.equal(calls.length, 0);
  await assert.rejects(saveLinkedLocation({ ...records[1], remark: 'Changed' }, records, api, warehouseOnly), /cannot modify/);
  assert.equal(calls.length, 0);
  await saveLinkedLocation({ ...records[0], remark: 'Warehouse notes' }, records, api, warehouseOnly);
  assert.equal(calls.length, 1);
});
test('renaming linked warehouse codes requires the destination area permission', async () => {
  const { saveLinkedLocation } = load('services/locationAssignment.js');
  const records = [{ id: 'wh', code: 'WH1', area: 'WAREHOUSE', linkedStockRoom: 'SR1' }, { id: 'sr', code: 'SR1', area: 'STOCK_ROOM', linkedWarehouse: 'WH1' }];
  const api = { update: async () => { throw Error('Must not write'); } };
  await assert.rejects(saveLinkedLocation({ ...records[0], code: 'WH2' }, records, api, area => area === 'WAREHOUSE'), /both areas/);
});
