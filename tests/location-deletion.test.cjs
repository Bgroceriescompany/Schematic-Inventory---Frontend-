const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');

function load(entry, fetch, react, failWrite = () => false) {
  const module = { exports: {} };
  const cache = new Map();
  const events = [];
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src', entry)], bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, external: ['react', 'react/jsx-runtime'], define: { 'import.meta.env': '{}' } }).outputFiles[0].text, {
    module, exports: module.exports, require: name => name === 'react' && react ? react : require(name), fetch, FormData, console,
    localStorage: { getItem: key => cache.get(key) || null, setItem: (key, value) => {
      if (failWrite(key, value, cache)) { const error = new Error('Storage quota exceeded'); error.name = 'QuotaExceededError'; throw error; }
      cache.set(key, value);
    }, removeItem: key => cache.delete(key) },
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
    const react = { ...require('react'), useContext: () => ({ token: null, isSessionReady: false }), useEffect() {}, useCallback: fn => fn, useMemo: fn => fn(), useState(initial) {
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


test('six confirmed location deletions finish when the legacy cache exceeds quota', async () => {
  const calls = [];
  const h = load('api/api.js', async (url, options) => {
    calls.push({ url, method: options.method });
    return { ok: true, json: async () => ({ success: true }) };
  }, undefined, key => key === 'store_mapping_db');
  const items = Array.from({ length: 7 }, (_, i) => ({ id: 'id-' + i, code: 'R1-G2-S' + i, area: 'STOCK_ROOM' }));
  const db = { blocks: items.map((item, i) => ({ id: 'b' + i, code: item.code })), mappings: [], locationCodes: items };
  h.cache.set('store-mapping-db-v2', JSON.stringify(db));
  h.cache.set('store_mapping_db', JSON.stringify(db));
  h.cache.set('bgs-stock-location-codes', JSON.stringify(items));
  h.cache.set('unrelated-user-data', 'keep me');
  for (const item of items.slice(0, 6)) await h.api.adminLocationCodeAPI.delete(item.id);
  assert.equal(calls.length, 6);
  assert.equal(JSON.parse(h.cache.get('store-mapping-db-v2')).blocks.length, 1);
  assert.equal(JSON.parse(h.cache.get('bgs-stock-location-codes'))[0].id, 'id-6');
  assert.equal(h.cache.has('store_mapping_db'), false);
  assert.equal(h.cache.get('unrelated-user-data'), 'keep me');
  assert.equal(h.events.filter(event => event.type === 'store_mapping_db_updated').length, 6);
});

test('retry reconciles an already-deleted ID only after a successful server snapshot', async () => {
  for (const stillExists of [false, true]) {
    const item = { id: 'retry', code: 'R1-G2-S1' };
    const h = load('api/api.js', async (url, options = {}) => options.method === 'DELETE'
      ? { ok: false, status: 400, json: async () => ({ message: 'Failed to delete location code: Location not found' }) }
      : { ok: true, json: async () => ({ success: true, data: stillExists ? [item] : [] }) });
    h.cache.set('bgs-stock-location-codes', JSON.stringify([item]));
    h.cache.set('store-mapping-db-v2', JSON.stringify({ blocks: [{ id: 'b', code: item.code }], mappings: [], locationCodes: [item] }));
    if (stillExists) {
      await assert.rejects(h.api.adminLocationCodeAPI.delete(item.id), /Location not found/);
      assert.equal(JSON.parse(h.cache.get('bgs-stock-location-codes')).length, 1);
    } else {
      await h.api.adminLocationCodeAPI.delete(item.id);
      assert.equal(JSON.parse(h.cache.get('bgs-stock-location-codes')).length, 0);
      assert.equal(JSON.parse(h.cache.get('store-mapping-db-v2')).blocks.length, 0);
    }
  }
});

test('primary cache quota can be recovered by removing only an identical legacy duplicate', async () => {
  const h = load('api/api.js', async () => ({ ok: true, json: async () => ({ success: true }) }), undefined,
    (key, value, cache) => key === 'store-mapping-db-v2' && cache.has('store_mapping_db'));
  const item = { id: 'delete', code: 'S1' };
  const raw = JSON.stringify({ blocks: [{ id: 'b', code: 'S1' }], locationCodes: [item], mappings: [] });
  h.cache.set('store-mapping-db-v2', raw);
  h.cache.set('store_mapping_db', raw);
  h.cache.set('bgs-stock-location-codes', JSON.stringify([item]));
  await h.api.adminLocationCodeAPI.delete(item.id);
  assert.equal(JSON.parse(h.cache.get('store-mapping-db-v2')).blocks.length, 0);
});


test('bulk deletion commits the cache once and reports progress for only the selected IDs', async () => {
  const calls = [];
  const h = load('api/api.js', async (url, options) => {
    calls.push({ url, method: options.method });
    return { ok: true, json: async () => ({ success: true }) };
  });
  const items = Array.from({ length: 21 }, (_, i) => ({ id: 'id-' + i, code: 'S' + i }));
  h.cache.set('bgs-stock-location-codes', JSON.stringify(items));
  h.cache.set('store-mapping-db-v2', JSON.stringify({ blocks: items.map(item => ({ id: item.id, code: item.code })), mappings: [], locationCodes: items }));
  const progress = [];
  const result = await h.api.adminLocationCodeAPI.deleteMany(items.slice(0, 20).map(item => item.id), (done, total) => progress.push([done, total]));
  assert.equal(result.error, '');
  assert.equal(result.completed.length, 20);
  assert.equal(calls.length, 20);
  assert.ok(calls.every(call => call.method === 'DELETE'));
  assert.deepEqual(progress[19], [20, 20]);
  assert.equal(h.events.filter(event => event.type === 'store_mapping_db_updated').length, 1);
  assert.equal(h.events.filter(event => event.type === 'stock_locations_updated').length, 1);
  assert.equal(JSON.parse(h.cache.get('bgs-stock-location-codes'))[0].id, 'id-20');
  assert.equal(JSON.parse(h.cache.get('store-mapping-db-v2')).blocks[0].id, 'id-20');
});

test('bulk failure stops further requests and commits only confirmed server deletions', async () => {
  const calls = [];
  const h = load('api/api.js', async url => {
    calls.push(url);
    return url.endsWith('/b') ? { ok: false, status: 400, json: async () => ({ message: 'Location has stock' }) }
      : { ok: true, json: async () => ({ success: true }) };
  });
  const items = ['a', 'b', 'c'].map(id => ({ id, code: id }));
  h.cache.set('bgs-stock-location-codes', JSON.stringify(items));
  h.cache.set('store-mapping-db-v2', JSON.stringify({ blocks: items, mappings: [], locationCodes: items }));
  const result = await h.api.adminLocationCodeAPI.deleteMany(['a', 'b', 'c']);
  assert.deepEqual(Array.from(result.completed), ['a']);
  assert.equal(result.error, 'Location has stock');
  assert.deepEqual(calls, ['/api/locations/a', '/api/locations/b']);
  assert.deepEqual(JSON.parse(h.cache.get('bgs-stock-location-codes')).map(item => item.id), ['b', 'c']);
  assert.equal(h.events.length, 2);
});


test('stock foreign-key rejection shows guidance and preserves the selected location', async () => {
  const h = load('api/api.js', async () => ({ ok: false, status: 400, json: async () => ({ message: 'update violates foreign key constraint stock_on_hand_location_id_fkey' }) }));
  const before = JSON.stringify([{ id: 'loc', code: 'R1-G4-S2' }]);
  h.cache.set('bgs-stock-location-codes', before);
  await assert.rejects(h.api.adminLocationCodeAPI.delete('loc'), /Move or adjust its stock first/);
  assert.equal(h.cache.get('bgs-stock-location-codes'), before);
  assert.equal(h.events.length, 0);
});
