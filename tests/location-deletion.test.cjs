const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');

function load(entry, fetch, react) {
  const module = { exports: {} };
  const cache = new Map();
  const events = [];
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src', entry)], bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, external: ['react', 'react/jsx-runtime'], define: { 'import.meta.env': '{}' } }).outputFiles[0].text, {
    module, exports: module.exports, require: name => name === 'react' && react ? react : require(name), fetch, FormData, console,
    localStorage: { getItem: key => cache.get(key) || null, setItem: (key, value) => cache.set(key, value) },
    window: { dispatchEvent: event => events.push(event) },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
  });
  return { api: module.exports, cache, events };
}

for (const area of ['STORE', 'STOCK_ROOM', 'WAREHOUSE']) {
  test(`deleting ${area} removes its map slot and code from both caches`, async () => {
    const h = load('api/api.js', async () => ({ ok: true, json: async () => ({ success: true }) }));
    const item = { id: 'delete', code: 'LOCATION-1', area };
    const keep = { id: 'keep', code: 'LOCATION-2', area };
    h.cache.set('bgs-stock-location-codes', JSON.stringify([item, keep]));
    h.cache.set('store-mapping-db-v2', JSON.stringify({ blocks: [{ id: 'b1', code: item.code }, { id: 'b2', code: keep.code }], locationCodes: [item, keep], mappings: [{ storeBlockId: 'b1', stockBlockId: 'b2' }] }));
    await h.api.adminLocationCodeAPI.delete(item.id);
    for (const key of ['store-mapping-db-v2', 'store_mapping_db']) {
      const db = JSON.parse(h.cache.get(key));
      assert.equal(db.blocks.length, 1);
      assert.equal(db.blocks[0].id, 'b2');
      assert.equal(db.locationCodes.length, 1);
      assert.equal(db.mappings.length, 0);
    }
    assert.equal(JSON.parse(h.cache.get('bgs-stock-location-codes'))[0].id, 'keep');
    assert.ok(h.events.some(event => event.type === 'store_mapping_db_updated'));
  });
}

test('failed deletion preserves cached locations and map slots', async () => {
  const h = load('api/api.js', async () => ({ ok: false, status: 400, json: async () => ({ message: 'Cannot delete' }) }));
  h.cache.set('bgs-stock-location-codes', '[{"id":"keep","code":"S1"}]');
  const before = [...h.cache];
  await assert.rejects(h.api.adminLocationCodeAPI.delete('keep'), /Cannot delete/);
  assert.deepEqual([...h.cache], before);
  assert.equal(h.events.length, 0);
});

test('reconciling an authoritative empty snapshot never restores deleted cached codes', () => {
  const h = load('mapping/store.jsx');
  h.cache.set('bgs-stock-location-codes', '[{"id":"deleted","code":"S1","area":"STORE"}]');
  const empty = { zones: [], tables: [], floors: [], blocks: [], mappings: [], products: [], locationCodes: [] };
  const next = h.api.sanitizeDbState(empty);
  assert.equal(next.locationCodes.length, 0);
  assert.equal(next.blocks.length, 0);
  assert.equal(next.zones.length, 0);
});

test('hierarchy deletion removes location codes matched by code even without blockId', () => {
  const { api } = load('mapping/db.js');
  const db = { zones: [{ id: 'z' }], tables: [{ id: 't', zoneId: 'z' }], floors: [{ id: 'f', tableId: 't' }], blocks: [{ id: 'b', floorId: 'f', code: 'S1' }], mappings: [], products: [{ id: 'product' }], locationCodes: [{ id: 'l', code: 'S1' }, { id: 'other', code: 'S2' }] };
  for (const [fn, id] of [['deleteBlock', 'b'], ['deleteFloor', 'f'], ['deleteTable', 't'], ['deleteZone', 'z']]) {
    const next = api[fn](db, id).db;
    assert.equal(next.blocks.length, 0);
    assert.equal(next.locationCodes.length, 1);
    assert.equal(next.locationCodes[0].id, 'other');
    assert.equal(next.products.length, 1);
  }
});

for (const fail of [false, true]) {
  test(`hierarchy deletion ${fail ? 'keeps state on server failure' : 'persists codes for locally generated slots before updating state'}`, async () => {
    const states = [];
    const react = { ...require('react'), useEffect() {}, useCallback: fn => fn, useMemo: fn => fn(), useState(initial) {
      const index = states.length;
      states.push(typeof initial === 'function' ? initial() : initial);
      return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
    } };
    const calls = [];
    const h = load('mapping/store.jsx', async (url, options) => {
      calls.push({ url, method: options.method });
      return { ok: !fail, status: fail ? 400 : 200, json: async () => ({ success: !fail, message: 'Delete failed' }) };
    }, react);
    const db = { zones: [{ id: 'z', area: 'STORE' }], tables: [{ id: 't', zoneId: 'z' }], floors: [{ id: 'f', tableId: 't' }], blocks: [{ id: 'b', floorId: 'f', code: 'S1' }], products: [], mappings: [], locationCodes: [{ id: 'loc', code: 'S1', area: 'STORE' }] };
    h.cache.set('store-mapping-db-v2', JSON.stringify(db));
    const value = h.api.StoreProvider({ children: null }).props.value;
    const { api } = load('mapping/db.js');
    const action = value.deleteHierarchyEntity(current => api.deleteBlock(current, 'b'));
    if (fail) {
      await assert.rejects(action, /Delete failed/);
      assert.equal(states[0].blocks.length, 1);
    } else {
      await action;
      assert.equal(calls[0].url, '/api/locations/loc');
      assert.equal(states[0].blocks.length, 0);
      assert.equal(states[0].locationCodes.length, 0);
    }
  });
}
