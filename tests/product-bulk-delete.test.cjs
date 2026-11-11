const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');

test('bulk product deletion sends one request with only the explicitly selected IDs', async () => {
  const calls = [];
  const module = { exports: {} };
  const result = { success: true, data: { deleted: [{ id: 'a', name: 'Coffee' }], failed: [{ id: 'b', name: 'Tea' }] } };
  const code = buildSync({ entryPoints: [path.join(__dirname, '../src/api/api.js')], bundle: true, platform: 'node', format: 'cjs', write: false,
    define: { 'import.meta.env': '{}' } }).outputFiles[0].text;
  vm.runInNewContext(code, { module, exports: module.exports, console, FormData,
    localStorage: { getItem: () => null },
    fetch: async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => result }; },
  });
  const response = await module.exports.adminProductAPI.deleteMany(['a', 'b']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/admin/products/bulk');
  assert.equal(calls[0].options.method, 'DELETE');
  assert.deepEqual(JSON.parse(calls[0].options.body), ['a', 'b']);
  assert.equal(response.data.failed[0].id, 'b');
});
