const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync, transformSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');

const category = { id: 'cat-test', description: 'Test products group', categoryType: 'PRODUCT' };
const cacheKey = 'bgs-stock-categories';
const bundle = buildSync({ entryPoints: [path.join(__dirname, '../src/api/api.js')], bundle: true, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' }, write: false }).outputFiles[0].text;
function setup(fetch) {
  const cache = new Map([[cacheKey, JSON.stringify([category])]]);
  const events = [];
  const mod = { exports: {} };
  vm.runInNewContext(bundle, {
    module: mod, exports: mod.exports, fetch, FormData, console,
    localStorage: { getItem: key => cache.get(key) || null, setItem: (key, value) => cache.set(key, value) },
    window: { dispatchEvent: event => events.push(event.type) }, CustomEvent: class { constructor(type) { this.type = type; } },
  });
  return { api: mod.exports.adminCategoryAPI, load: mod.exports.loadStockCategories, cache, events, stored: () => JSON.parse(cache.get(cacheKey)) };
}
const ok = data => ({ ok: true, json: async () => ({ success: true, data }) });

test('category reads replace stale cached rows and never trigger another refresh', async () => {
  const app = setup(async () => ok([]));
  assert.equal((await app.api.getAll()).data.length, 0);
  assert.equal((await app.api.getAll()).data.length, 0);
  assert.deepEqual(app.stored(), []);
  assert.deepEqual(app.events, []);
});

test('deleting the last category stays deleted even with a legacy planogram cache', async () => {
  let deleted = false;
  const app = setup(async (_, options) => {
    if (options.method === 'DELETE') { deleted = true; return ok(null); }
    return ok(deleted ? [] : [category]);
  });
  app.cache.set('store_mapping_db', JSON.stringify({ products: [{ id: 'old', nameEn: category.description }] }));
  await app.api.delete(category.id);
  assert.equal((await app.api.getAll()).data.length, 0);
  assert.equal(app.load().length, 0);
  assert.deepEqual(app.stored(), []);
  assert.deepEqual(app.events, ['stock_categories_updated']);
});

test('filtered category reads retain the complete server list in cache', async () => {
  const location = { id: 'location-cat', description: 'Beverages shelf', categoryType: 'LOCATION' };
  const app = setup(async () => ok([category, location]));
  const response = await app.api.getAll('LOCATION');
  assert.equal(response.data.length, 1);
  assert.equal(response.data[0].id, location.id);
  assert.equal(app.stored().length, 2);
});

test('failed category mutations preserve cache and report failure', async () => {
  const app = setup(async () => ({ ok: false, status: 409, json: async () => ({ message: 'Category is in use' }) }));
  await assert.rejects(app.api.delete(category.id), /Category is in use/);
  await assert.rejects(app.api.create({ description: 'New category' }), /Category is in use/);
  await assert.rejects(app.api.update(category.id, { description: 'Changed' }), /Category is in use/);
  assert.deepEqual(app.stored(), [category]);
  assert.deepEqual(app.events, []);
});

test('application-level category deletion failure does not alter local state', async () => {
  const app = setup(async () => ({ ok: true, json: async () => ({ success: false, message: 'Delete rejected' }) }));
  await assert.rejects(app.api.delete(category.id), /Delete rejected/);
  assert.deepEqual(app.stored(), [category]);
});

test('opening and refreshing Categories never creates missing categories from products', async () => {
  const effects = [], listeners = new Map();
  let reads = 0, writes = 0;
  const jsx = (type, props) => ({ type, props });
  const mod = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(__dirname, '../src/pages/Stock/Categories.jsx'), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'cjs' }).code, {
    module: mod, exports: mod.exports,
    window: { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener() {} },
    require(id) {
      if (id === 'react') return { useState: value => [value, () => {}], useCallback: fn => fn, useMemo: fn => fn(), useEffect: fn => effects.push(fn) };
      if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (id.includes('LanguageContext')) return { useLanguage: () => ({ lang: 'en' }) };
      if (id.includes('ThemeContext')) return { useTheme: () => ({ isDark: false }) };
      if (id.endsWith('/api')) return {
        adminCategoryAPI: { getAll: async () => { reads++; return { success: true, data: [] }; }, create: async () => { writes++; } },
        adminProductAPI: { getAll: async () => ({ data: [{ category: 'Test products group' }] }) },
      };
      if (id.endsWith('confirmDelete') || id.endsWith('.css')) return {};
      if (id === './stockUI') return new Proxy({}, { get: (_, name) => name });
      throw Error(id);
    },
  });
  mod.exports.Categories();
  effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  listeners.get('stock_categories_updated')();
  listeners.get('products_updated')();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads, 3);
  assert.equal(writes, 0);
});
