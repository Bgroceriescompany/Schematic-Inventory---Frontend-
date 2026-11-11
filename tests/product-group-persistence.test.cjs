const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');

const group = { id: 'pg-1', code: 'PG-0001', description: 'Test products group' };
const cacheKey = 'bgs-stock-product-groups';
const bundle = buildSync({ entryPoints: [path.join(__dirname, '../src/api/api.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
function setup(fetch) {
  const cache = new Map([[cacheKey, JSON.stringify([group])]]);
  const mod = { exports: {} };
  vm.runInNewContext(bundle, {
    module: mod, exports: mod.exports, fetch, FormData, console,
    localStorage: { getItem: key => cache.get(key) || null, setItem: (key, value) => cache.set(key, value) },
    window: { dispatchEvent() {} }, CustomEvent: class {}, Event: class {},
  });
  return { api: mod.exports.adminProductGroupAPI, cache, stored: () => JSON.parse(cache.get(cacheKey)) };
}
const ok = data => ({ ok: true, json: async () => ({ success: true, data }) });

test('deleting the last group stays deleted across repeated list refreshes and offline reads', async () => {
  let deleted = false, offline = false;
  const app = setup(async (_, options) => {
    if (offline) throw Error('Offline');
    if (options.method === 'DELETE') { deleted = true; return ok(null); }
    return ok(deleted ? [] : [group]);
  });
  await app.api.delete(group.id);
  assert.deepEqual(app.stored(), []);
  assert.equal((await app.api.getAll()).data.length, 0);
  assert.equal((await app.api.getAll()).data.length, 0);
  offline = true;
  assert.equal((await app.api.getAll()).data.length, 0);
});

test('an empty server list replaces stale cached groups instead of reviving them', async () => {
  const app = setup(async () => ok([]));
  assert.equal((await app.api.getAll()).data.length, 0);
  assert.deepEqual(app.stored(), []);
});

test('failed server deletion rejects and preserves the existing group', async () => {
  const app = setup(async () => ({ ok: false, status: 409, json: async () => ({ message: 'Group is in use' }) }));
  await assert.rejects(app.api.delete(group.id), /Group is in use/);
  assert.deepEqual(app.stored(), [group]);
});

test('application-level delete failure is not reported as successful', async () => {
  const app = setup(async () => ({ ok: true, json: async () => ({ success: false, message: 'Deletion rejected' }) }));
  await assert.rejects(app.api.delete(group.id), /Deletion rejected/);
  assert.deepEqual(app.stored(), [group]);
});

test('failed create and update cannot leave phantom product groups in the cache', async () => {
  const app = setup(async () => { throw Error('Server unavailable'); });
  await assert.rejects(app.api.create({ description: 'Another group' }), /Server unavailable/);
  await assert.rejects(app.api.update(group.id, { description: 'Changed' }), /Server unavailable/);
  assert.deepEqual(app.stored(), [group]);
});
