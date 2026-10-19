const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
function load(file) {
  const mod = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils', file)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: mod, exports: mod.exports });
  return mod.exports;
}
const { buildShelfAlerts, groupDashboardProducts, stockAreaTotals } = load('dashboardStock.js');
const { buildStockReport } = load('stockReport.js');
const rows = [
  { productKey: '1', productId: '1', name: 'Coffee', sku: 'C1', area: 'STORE', locationCode: 'S1', qty: 2, minStock: 3 },
  { productKey: '1', productId: '1', name: 'Coffee', sku: 'C1', area: 'STORE', locationCode: 'S1', qty: 4, minStock: 3 },
  { productKey: '1', productId: '1', name: 'Coffee', sku: 'C1', area: 'STORE', locationCode: 'S2', qty: 0, minStock: 3 },
  { productKey: '1', productId: '1', name: 'Coffee', sku: 'C1', area: 'WAREHOUSE', locationCode: 'W1', qty: 40 },
  { productKey: '2', productId: '2', name: 'Tea', sku: 'T1', area: 'STOCK_ROOM', locationCode: 'R1', qty: 0 },
];
test('refill alerts sum batches per shelf and never substitute warehouse balances', () => {
  const alerts = buildShelfAlerts(rows, [{ code: 'S2', capacity: 12 }]);
  assert.equal(alerts.length, 1); assert.equal(alerts[0].location, 'S2');
  assert.equal(alerts[0].stock, 0); assert.equal(alerts[0].neededQty, 12);
});
test('unknown balances do not become empty shelves and zero reorder levels are respected', () => {
  assert.equal(buildShelfAlerts([{ ...rows[0], qty: null }]).length, 0);
  assert.equal(buildShelfAlerts([{ ...rows[0], qty: 1, minStock: 0 }]).length, 0);
  const [alert] = buildShelfAlerts([{ ...rows[0], qty: 0, minStock: 0 }]);
  assert.equal(alert.capacity, null); assert.equal(alert.neededQty, 1);
});
test('gallery groups the same product across locations without losing totals', () => {
  const [coffee] = groupDashboardProducts(rows);
  assert.equal(coffee.total, 46); assert.equal(coffee.areas.STORE, 6); assert.equal(coffee.areas.WAREHOUSE, 40);
  const totals = stockAreaTotals(rows);
  assert.equal(totals[0].products, 1); assert.equal(totals[1].products, 0);
});
test('saved catalog pictures follow ledger identity into reports', () => {
  const [row] = buildStockReport([{ productId: '1', locationArea: 'STORE', qty: 3 }], [{ id: '1', name: 'Coffee', imageUrl: '/images/coffee.jpg' }], []);
  assert.equal(row.imageUrl, '/images/coffee.jpg'); assert.equal(row.name, 'Coffee');
});
