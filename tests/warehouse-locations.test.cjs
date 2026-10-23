const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');

function load(entry, fetch) {
  const module = { exports: {} };
  const cache = new Map();
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src', entry)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, {
    module, exports: module.exports, fetch, FormData, console,
    localStorage: { getItem: key => cache.get(key) || null, setItem: (key, value) => cache.set(key, value) },
    window: { dispatchEvent() {} }, CustomEvent: class {}, Event: class {},
  });
  return { api: module.exports, cache };
}
const empty = () => ({ zones: [], tables: [], floors: [], blocks: [], mappings: [], locationCodes: [], products: [] });

test('warehouse create, update and delete keep the Location hierarchy in sync', async () => {
  const h = load('api/api.js', async (_, opts) => ({ ok: true, json: async () => ({ success: true, data: opts.body ? JSON.parse(opts.body) : null }) }));
  h.cache.set('store-mapping-db-v2', JSON.stringify(empty()));
  const created = (await h.api.adminLocationCodeAPI.create({ code: 'WH-01-A01', area: 'WAREHOUSE', zone: 'WH-01' })).data;
  let db = JSON.parse(h.cache.get('store-mapping-db-v2'));
  assert.equal(db.zones[0].area, 'WAREHOUSE');
  assert.equal(created.locationType, 'WAREHOUSE');
  await h.api.adminLocationCodeAPI.update(created.id, { ...created, code: 'WH-01-A02', fullCode: 'WH-01-A02' });
  db = JSON.parse(h.cache.get('store-mapping-db-v2'));
  assert.equal(db.blocks.length, 1);
  assert.equal(db.blocks[0].code, 'WH-01-A02');
  await h.api.adminLocationCodeAPI.delete(created.id);
  db = JSON.parse(h.cache.get('store-mapping-db-v2'));
  assert.equal(db.blocks.length, 0);
  assert.equal(db.locationCodes.length, 0);
});

test('area filters and other-area resets preserve Warehouse locations', async () => {
  for (const area of ['STORE', 'STOCK_ROOM']) {
    const h = load('api/api.js', async () => { throw Error('offline'); });
    const items = ['STORE', 'STOCK_ROOM', 'WAREHOUSE'].map((area, i) => ({ id: String(i), code: `CODE-${i}`, area }));
    h.cache.set('bgs-stock-location-codes', JSON.stringify(items));
    const result = await h.api.adminLocationCodeAPI.getAll({ area: 'WAREHOUSE' });
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].area, 'WAREHOUSE');
    await h.api.adminLocationCodeAPI.resetByArea(area);
    const remaining = JSON.parse(h.cache.get('bgs-stock-location-codes'));
    assert.equal(remaining.length, 2);
    assert.ok(remaining.some(item => item.area === 'WAREHOUSE'));
    assert.ok(!remaining.some(item => item.area === area));
  }
});

test('a failed delete preserves warehouse data', async () => {
  const h = load('api/api.js', async () => ({ ok: false, status: 400, json: async () => ({ message: 'Location in use' }) }));
  const data = JSON.stringify([{ id: 'warehouse', code: 'WH-1', area: 'WAREHOUSE' }]);
  h.cache.set('bgs-stock-location-codes', data);
  await assert.rejects(h.api.adminLocationCodeAPI.delete('warehouse'), /Location in use/);
  assert.equal(h.cache.get('bgs-stock-location-codes'), data);
});

test('planogram building separates matching warehouse and stock room zone names', () => {
  const { api } = load('utils/planogramData.js');
  const db = api.buildPlanogramDB([
    { code: 'WH-A01', area: 'WAREHOUSE', zone: 'A', aisle: 'A01', bay: 'B01', shelf: 'S01' },
    { code: 'SR-A01', area: 'STOCK_ROOM', zone: 'A', round: 'R1', block: 'R1', cell: 'S01' },
  ]);
  assert.equal(db.zones.filter(zone => zone.area === 'WAREHOUSE').length, 1);
  assert.equal(db.zones.filter(zone => zone.area === 'STOCK_ROOM').length, 1);
  assert.equal(new Set(db.tables.map(table => table.id)).size, 2);
  assert.equal(db.locationCodes.find(item => item.code === 'WH-A01').area, 'WAREHOUSE');
});

function linkHarness() {
  const { api } = load('services/locationAssignment.js');
  const records = new Map([
    ['main', { id: 'main', code: 'BG01-MAIN', area: 'STORE', productId: 'product-1', linkedStockRoom: 'SR-01' }],
    ['room', { id: 'room', code: 'SR-01', area: 'STOCK_ROOM', linkedStoreLocations: ['BG01-MAIN'], linkedWarehouseLocations: [] }],
    ['warehouse', { id: 'warehouse', code: 'WH-01', area: 'WAREHOUSE', linkedStockRoom: '' }],
  ]);
  const mutations = [];
  const persistence = {
    update: async (id, data) => { mutations.push(id); records.set(id, structuredClone({ ...data, id })); return { data: records.get(id) }; },
    create: async data => { const saved = { ...data, id: 'new-location' }; records.set(saved.id, saved); return { data: saved }; },
  };
  const save = location => api.saveLinkedLocation(location, [...records.values()], persistence);
  return { records, mutations, save };
}

test('Warehouse links to Stock Room and unlink preserves Main Store links and products', async () => {
  const h = linkHarness();
  await h.save({ ...h.records.get('warehouse'), linkedStockRoom: 'SR-01' });
  assert.deepEqual([...h.records.get('room').linkedWarehouseLocations], ['WH-01']);
  assert.equal(h.records.get('room').linkedStoreLocations[0], 'BG01-MAIN');
  assert.equal(h.records.get('main').productId, 'product-1');
  await h.save({ ...h.records.get('warehouse'), linkedStockRoom: '' });
  assert.equal(h.records.get('room').linkedWarehouseLocations.length, 0);
  assert.equal(h.records.get('room').linkedStoreLocations[0], 'BG01-MAIN');
});

test('Stock Room can link Main Store and Warehouse at the same time, and unlink independently', async () => {
  const h = linkHarness();
  await h.save({ ...h.records.get('room'), linkedWarehouseLocations: ['WH-01'] });
  assert.equal(h.records.get('warehouse').linkedStockRoom, 'SR-01');
  assert.equal(h.records.get('main').linkedStockRoom, 'SR-01');
  await h.save({ ...h.records.get('room'), linkedWarehouseLocations: [] });
  assert.equal(h.records.get('warehouse').linkedStockRoom, '');
  assert.equal(h.records.get('main').linkedStockRoom, 'SR-01');
  assert.equal(h.records.get('room').linkedStoreLocations[0], 'BG01-MAIN');
});

test('direct Warehouse to Main Store and wrong-area links are rejected before saving', async () => {
  const h = linkHarness();
  await assert.rejects(h.save({ ...h.records.get('warehouse'), linkedStockRoom: 'BG01-MAIN' }), /does not belong to STOCK_ROOM/);
  await assert.rejects(h.save({ ...h.records.get('warehouse'), linkedStoreLocations: ['BG01-MAIN'] }), /through Stock Room/);
  await assert.rejects(h.save({ ...h.records.get('main'), linkedWarehouseLocations: ['WH-01'] }), /through Stock Room/);
  assert.equal(h.mutations.length, 0);
});

test('renaming a warehouse updates reverse references and keeps other linked warehouses', async () => {
  const h = linkHarness();
  h.records.set('room', { ...h.records.get('room'), linkedWarehouseLocations: ['WH-01', 'WH-OTHER'] });
  await h.save({ ...h.records.get('warehouse'), code: 'WH-RENAMED', linkedStockRoom: 'SR-01' });
  assert.deepEqual([...h.records.get('room').linkedWarehouseLocations], ['WH-OTHER', 'WH-RENAMED']);
});
