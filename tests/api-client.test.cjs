const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { buildSync } = require('esbuild');
const publicExports = require('./fixtures/api-public-exports.json');

function load(entry = 'client.js', initial = {}, fetch, base = '/api') {
  const module = { exports: {} };
  const storage = new Map(Object.entries(initial));
  const events = [];
  const code = buildSync({
    entryPoints: [path.join(__dirname, '../src/api', entry)],
    bundle: true, platform: 'node', format: 'cjs', write: false,
    define: { 'import.meta.env': JSON.stringify({ VITE_API_BASE: base }) },
  }).outputFiles[0].text;
  vm.runInNewContext(code, {
    module, exports: module.exports, fetch, FormData, URLSearchParams, console,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    window: { dispatchEvent: event => events.push(event.type) },
    CustomEvent: class { constructor(type) { this.type = type; } },
  });
  return { api: module.exports, storage, events };
}

test('shared client preserves configured base, request body and header overrides', async () => {
  const h = load('client.js', { store_mapping_token: 'primary', token: 'fallback' }, async (url, options) => {
    assert.equal(url, 'https://api.example.com/api/products?active=true');
    assert.equal(options.method, 'POST');
    assert.equal(options.body, '{"name":"Rice"}');
    assert.equal(options.headers.Authorization, 'Bearer primary');
    assert.equal(options.headers['Content-Type'], 'application/custom+json');
    return { ok: true, json: async () => ({ success: true }) };
  }, 'https://api.example.com/api');
  assert.equal((await h.api.request('/products?active=true', {
    method: 'POST', body: '{"name":"Rice"}', headers: { 'Content-Type': 'application/custom+json' },
  })).success, true);
});

test('multipart upload leaves the boundary header to the browser', async () => {
  const body = new FormData();
  body.append('name', 'Rice');
  const h = load('client.js', { token: 'valid' }, async (_, options) => {
    assert.equal(options.body, body);
    assert.equal(options.headers['Content-Type'], undefined);
    assert.equal(options.headers.Authorization, 'Bearer valid');
    return { ok: true, json: async () => ({}) };
  });
  await h.api.request('/products', { method: 'POST', body });
});

test('401 expires the current authenticated session exactly once', async () => {
  const h = load('client.js', { store_mapping_token: 'expired', token: 'expired', user: '{}' },
    async () => ({ ok: false, status: 401, json: async () => ({ message: 'Expired' }) }));
  await assert.rejects(h.api.request('/products'), /Expired/);
  assert.equal(h.storage.has('store_mapping_token'), false);
  assert.equal(h.storage.has('token'), false);
  assert.equal(h.storage.has('user'), false);
  assert.equal(h.storage.get('isLoggedIn'), 'false');
  assert.equal(h.storage.get('sessionExpired'), 'true');
  assert.deepEqual(h.events, ['session_timeout']);
});

test('a delayed 401 does not clear a newer login token', async () => {
  let finish;
  const h = load('client.js', { store_mapping_token: 'old' }, () => new Promise(resolve => { finish = resolve; }));
  const pending = h.api.request('/products');
  h.storage.set('store_mapping_token', 'new');
  finish({ ok: false, status: 401, json: async () => ({ message: 'Old session expired' }) });
  await assert.rejects(pending, /Old session expired/);
  assert.equal(h.storage.get('store_mapping_token'), 'new');
  assert.deepEqual(h.events, []);
});

test('missing and demo tokens are never sent as bearer credentials', async () => {
  for (const token of ['', 'offline-demo-token', 'null', 'undefined']) {
    const h = load('client.js', { token }, async (_, options) => {
      assert.equal(options.headers.Authorization, undefined);
      return { ok: false, status: 401, json: async () => ({ message: 'Login required' }) };
    });
    await assert.rejects(h.api.request('/products'), /Login required/);
    assert.deepEqual(h.events, []);
  }
});

test('validation details and non-JSON errors remain available to callers', async () => {
  const h = load('client.js', {}, async () => ({
    ok: false, status: 400, json: async () => ({ message: 'Invalid product', data: { name: 'Required' } }),
  }));
  await assert.rejects(h.api.request('/products'), error => {
    assert.equal(error.message, 'Invalid product');
    assert.equal(error.data.name, 'Required');
    assert.equal(error.fields, error.data);
    return true;
  });
  const unavailable = load('client.js', {}, async () => ({
    ok: false, status: 502, statusText: 'Bad Gateway', json: async () => { throw new Error('HTML response'); },
  }));
  await assert.rejects(unavailable.api.request('/products'), /Bad Gateway/);
});

test('compatibility aliases preserve object identity in both entry points', () => {
  const main = load('api.js').api;
  const stock = load('stockApi.js').api;
  assert.equal(main.locationCodeAPI, main.adminLocationCodeAPI);
  assert.equal(main.adminLocationAPI, main.adminLocationCodeAPI);
  assert.equal(main.adminPendingReceiptPOAPI, main.adminReceiptPOAPI);
  assert.equal(stock.adminPendingReceiptPOAPI, stock.adminReceiptPOAPI);
});

test('both public entry points retain every pre-refactor export', () => {
  for (const entry of ['api', 'stockApi']) {
    assert.deepEqual(Object.keys(load(entry + '.js').api).sort(), publicExports[entry]);
  }
});

test('stock entry point preserves its receiving contract and shares the configured API base', async () => {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push([url, options?.method || 'GET']);
    return { ok: true, json: async () => ({ success: true, data: [] }) };
  };
  const main = load('api.js', {}, fetch, 'https://api.example.com/api').api;
  const stock = load('stockApi.js', {}, fetch, 'https://api.example.com/api').api;
  await main.receivingAPI.getStagingInventory();
  await stock.receivingAPI.getStagingInventory();
  await stock.cycleCountAPI.listSessions();
  assert.equal(calls[0][0], 'https://api.example.com/api/receiving/staging');
  assert.equal(calls[1][0], 'https://api.example.com/api/receiving/staging');
  assert.equal(calls[2][0], 'https://api.example.com/api/cycle-counts');
  assert.equal(typeof main.receivingAPI.receiveBatchIntoStaging, 'function');
  assert.equal(typeof stock.receivingAPI.receiveBatchIntoStaging, 'undefined');
  assert.equal(typeof stock.receivingAPI.receiveIntoStaging, 'function');
});
