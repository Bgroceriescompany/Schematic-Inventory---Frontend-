const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const moduleData = { exports: {} };
vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils/productLocationStock.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: moduleData, exports: moduleData.exports });
const { buildProductLocationIndex, getProductLocationRows, selectLocationStock, sumLocationStock, locationQuantity, locationStockKey, getLocationOptions, loadAllLocationStock } = moduleData.exports;
const product = { id: 'p1', code: 'SKU1' };
const ledger = [
  { id: '1', productId: 'p1', productSku: 'SKU1', locationCode: 'M1', locationArea: 'STORE', qty: 3 },
  { id: '2', productId: 'p1', productSku: 'SKU1', locationCode: 'R1', locationArea: 'STOCK_ROOM', qty: 7 },
  { id: '3', productId: 'p1', productSku: 'SKU1', locationCode: 'WH1', locationArea: 'WAREHOUSE', qty: 11, batchNo: 'A' },
  { id: '4', productId: 'p1', productSku: 'SKU1', locationCode: 'WH1', locationArea: 'WAREHOUSE', qty: 13, batchNo: 'B' },
  { id: '5', productId: 'p1', productSku: 'SKU1', locationCode: 'WH2', locationArea: 'WAREHOUSE', qty: 0 },
];

test('area and exact-code quantities include every batch without doubling ID/SKU matches', () => {
  const rows = getProductLocationRows(product, buildProductLocationIndex(ledger));
  assert.equal(rows.length, 5);
  assert.equal(sumLocationStock(rows), 34);
  assert.equal(sumLocationStock(selectLocationStock(rows, 'STORE')), 3);
  assert.equal(sumLocationStock(selectLocationStock(rows, 'STOCK_ROOM')), 7);
  assert.equal(sumLocationStock(selectLocationStock(rows, 'WAREHOUSE')), 24);
  assert.equal(locationQuantity(selectLocationStock(rows, 'WAREHOUSE', 'WAREHOUSE:WH1')), 24);
  assert.equal(locationQuantity(selectLocationStock(rows, 'WAREHOUSE', 'WAREHOUSE:WH2')), 0);
  assert.equal(selectLocationStock(rows, 'STORE', 'WAREHOUSE:WH1').length, 0);
});
test('assignments appear without inventing a per-location balance or duplicating stock', () => {
  const locations = [
    { id: 'wh1', code: 'WH1', area: 'WAREHOUSE', productIds: ['p1'], assignedProducts: ['SKU1'] },
    { id: 'wh3', code: 'WH3', area: 'WAREHOUSE', productIds: ['p1', 'p2'], assignedProductSkus: ['SKU1', 'SKU2'] },
  ];
  const rows = getProductLocationRows(product, buildProductLocationIndex(ledger, locations));
  assert.equal(rows.length, 6);
  assert.equal(sumLocationStock(rows), 34);
  const assignment = selectLocationStock(rows, 'WAREHOUSE', 'WAREHOUSE:WH3');
  assert.equal(assignment.length, 1);
  assert.equal(locationQuantity(assignment), null);
  assert.equal(getProductLocationRows({ id: 'p2', code: 'SKU2' }, buildProductLocationIndex([], locations)).length, 1);
});
test('explicit warehouse metadata wins over misleading rack codes and location options are unique', () => {
  const rows = getProductLocationRows(product, buildProductLocationIndex([
    { productId: 'p1', locationId: 'loc', locationCode: 'R1', qty: '4' },
    { productId: 'p1', locationCode: 'R1', locationArea: 'STORE', qty: '2' },
  ], [{ id: 'loc', code: 'R1', area: 'WAREHOUSE' }]));
  assert.equal(rows[0].locationArea, 'WAREHOUSE');
  assert.equal(rows[0].qty, 4);
  const options = getLocationOptions([{ stockLocations: rows }, { stockLocations: rows }]);
  assert.equal(options.length, 2);
  assert.equal(getLocationOptions([{ stockLocations: rows }], 'WAREHOUSE').length, 1);
  assert.notEqual(locationStockKey(rows[0]), locationStockKey(rows[1]));
});
test('invalid and missing quantities remain unknown, while numeric zero remains zero', () => {
  const rows = getProductLocationRows(product, buildProductLocationIndex([
    { productId: 'p1', locationCode: 'WH1', locationArea: 'WAREHOUSE', qty: '' },
    { productId: 'p1', locationCode: 'WH2', locationArea: 'WAREHOUSE', qty: 'bad' },
    { productId: 'p1', locationCode: 'WH3', locationArea: 'WAREHOUSE', qty: '0' },
  ]));
  assert.equal(locationQuantity(rows.slice(0, 2)), null);
  assert.equal(locationQuantity(rows.slice(2)), 0);
});
test('stock loader retrieves later pages and preserves distinct batches', async () => {
  const pages = [];
  const records = await loadAllLocationStock(async ({ page, size }) => {
    pages.push(page);
    assert.equal(size, 500);
    return { data: { content: Array.from({ length: page === 0 ? 500 : 2 }, (_, n) => ({ id: String(page * 500 + n), qty: 1 })), totalPages: 2, last: page === 1 } };
  });
  assert.deepEqual(pages, [0, 1]);
  assert.equal(records.length, 502);
  assert.equal(sumLocationStock(records), 502);
});
test('partial or failed stock reads never become complete zero balances', async () => {
  await assert.rejects(loadAllLocationStock(async ({ page }) => {
    if (page === 1) throw Error('Network failure');
    return { data: { content: [{ id: '1' }], totalPages: 2, last: false } };
  }), /Network failure/);
  await assert.rejects(loadAllLocationStock(async () => ({ data: {} })), /Invalid/);
  await assert.rejects(loadAllLocationStock(async () => ({ data: { content: [], totalPages: 2, last: false } })), /Incomplete/);
});
