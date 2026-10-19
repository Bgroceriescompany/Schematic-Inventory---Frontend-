const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');
test('pagination limits rows, navigates, resets filters and clamps deleted pages', () => {
  let state, effect;
  const module = { exports: {} };
  const react = { useState: initial => { state ??= initial; return [state, next => { state = typeof next === 'function' ? next(state) : next; }]; }, useEffect: fn => { effect = fn; } };
  vm.runInNewContext(transformSync(fs.readFileSync(require('node:path').join(__dirname, '../src/components/ListPagination.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs' }).code, { module, exports: module.exports, require: () => react });
  const rows = Array.from({ length: 23 }, (_, i) => i);
  const render = (items = rows, key = '') => { const result = module.exports.useListPagination(items, key); effect(); return result; };
  let p = render(); assert.equal(p.items.length, 10); assert.equal(p.items[0], 0);
  p.setPage(2); p = render(); assert.equal(p.items[0], 10); assert.equal(p.items.length, 10);
  p.setPage(3); p = render(); assert.equal(p.items.length, 3);
  p = render(rows.slice(0, 11)); assert.equal(p.page, 2); assert.equal(p.items.length, 1);
  p = render(rows, 'search'); assert.equal(p.page, 1);
  p = render([], 'empty'); assert.equal(p.page, 1); assert.equal(p.totalPages, 1); assert.equal(p.items.length, 0);
});
