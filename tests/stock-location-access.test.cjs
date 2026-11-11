const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
function load(file) {
  const module = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src', file)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module, exports: module.exports });
  return module.exports;
}
const { canManageStockLocation } = load('utils/stockLocationAccess.js');
test('stock controller can transfer only warehouse to stock room and stock room to main store', () => {
  const { canTransferStockAreas } = load('utils/stockLocationAccess.js');
  for (const from of ['RECEIVING', 'WAREHOUSE', 'STOCK_ROOM', 'STORE']) {
    for (const to of ['RECEIVING', 'WAREHOUSE', 'STOCK_ROOM', 'STORE']) {
      assert.equal(canTransferStockAreas('STOCK_CONTROLLER', from, to),
        (from === 'WAREHOUSE' && to === 'STOCK_ROOM') || (from === 'STOCK_ROOM' && to === 'STORE'), `${from} -> ${to}`);
    }
  }
  assert.equal(canManageStockLocation('STOCK_CONTROLLER', 'WAREHOUSE'), false);
});
test('warehouse can transfer only receiving to warehouse and warehouse to stock room', () => {
  const { canTransferStockAreas } = load('utils/stockLocationAccess.js');
  for (const from of ['RECEIVING', 'WAREHOUSE', 'STOCK_ROOM', 'STORE']) {
    for (const to of ['RECEIVING', 'WAREHOUSE', 'STOCK_ROOM', 'STORE']) {
      assert.equal(canTransferStockAreas('WAREHOUSE_STAFF', from, to),
        (from === 'RECEIVING' && to === 'WAREHOUSE') || (from === 'WAREHOUSE' && to === 'STOCK_ROOM'), `${from} -> ${to}`);
    }
  }
});
for (const [role, allowed] of [['STOCK_CONTROLLER', ['STORE', 'STOCK_ROOM']], ['WAREHOUSE_STAFF', ['WAREHOUSE']], ['ADMIN', ['STORE', 'STOCK_ROOM', 'WAREHOUSE']], ['UNKNOWN', []]]) {
  test(`${role} stock location boundaries`, () => {
    for (const area of ['STORE', 'STOCK_ROOM', 'WAREHOUSE']) assert.equal(canManageStockLocation({ role }, area), allowed.includes(area));
  });
}
test('warehouse operational preset opens deductions without other location areas or catalog editing', () => {
  const { createDefaultPermissions } = load('data/rolePrivilegesData.js');
  const { canOpenStockRoute } = load('data/stockRoutePermissions.js');
  const p = createDefaultPermissions('WAREHOUSE_OPERATIONS');
  const permission = (m, f) => (f ? p.features[f] : p.modules[m]) || 'NO_ACCESS';
  assert.equal(canOpenStockRoute('/admin/products/issue-products', permission), true);
  assert.equal(canOpenStockRoute('/admin/products/stock-transfer', permission), true);
  for (const route of ['/admin/products/location-codes/main-store', '/admin/products/location-codes/stock-room', '/admin/products/manage']) assert.equal(canOpenStockRoute(route, permission), false);
});
test('missing identity and missing area do not grant stock-controller access', () => {
  assert.equal(canManageStockLocation(null, 'STORE'), false);
  assert.equal(canManageStockLocation('STOCK_CONTROLLER', null), false);
  assert.equal(canManageStockLocation('ROLE_WAREHOUSE_STAFF', 'STORE'), false);
});

test('deductions include receiving and respect role management restrictions', () => {
  const { canDeductStockLocation } = load('utils/stockLocationAccess.js');
  for (const [role, allowed] of [['STOCK_CONTROLLER', ['RECEIVING', 'STORE', 'STOCK_ROOM']], ['WAREHOUSE_STAFF', ['RECEIVING', 'WAREHOUSE']]]) {
    for (const area of ['RECEIVING', 'STORE', 'STOCK_ROOM', 'WAREHOUSE']) {
      assert.equal(canDeductStockLocation(role, { area }, () => 'MODIFY'), allowed.includes(area));
      assert.equal(canDeductStockLocation(role, { area }, () => 'READ'), false);
      assert.equal(canDeductStockLocation(role, { area }, () => 'NO_ACCESS'), false);
    }
    assert.equal(canDeductStockLocation(role, { code: 'BG01-SR-RCV-A-B01-A', area: 'STOCK_ROOM' }), true);
  }
  const { createDefaultPermissions } = load('data/rolePrivilegesData.js');
  assert.equal(createDefaultPermissions('WAREHOUSE_OPERATIONS').features.stock_deduct_receiving, 'MODIFY');
  assert.equal(createDefaultPermissions('WAREHOUSE_OPERATIONS').features.stock_deduct_store, 'NO_ACCESS');
  assert.equal(createDefaultPermissions('OPERATIONS').features.stock_deduct_warehouse, 'NO_ACCESS');
});

test('administrators only transfer supported routes with Modify permission', () => {
  const { canTransferStockAreas, TRANSFER_ROUTES } = load('utils/stockLocationAccess.js');
  for (const from of ['RECEIVING', 'WAREHOUSE', 'STOCK_ROOM', 'STORE']) {
    for (const to of ['RECEIVING', 'WAREHOUSE', 'STOCK_ROOM', 'STORE']) {
      assert.equal(canTransferStockAreas('ADMIN', from, to, () => 'MODIFY'), TRANSFER_ROUTES.some(r => r.from === from && r.to === to));
      assert.equal(canTransferStockAreas('ADMIN', from, to, () => 'NO_ACCESS'), false);
      assert.equal(canTransferStockAreas('ADMIN', from, to, () => 'READ'), false);
    }
  }
});
