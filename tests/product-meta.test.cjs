const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');
const { transformSync } = require('esbuild');

function loadMetadata(raw) {
  let reads = 0;
  const module = { exports: {} };
  const source = readFileSync(path.join(__dirname, '../src/utils/productMeta.js'), 'utf8');
  vm.runInNewContext(transformSync(source, { format: 'cjs' }).code, {
    module, exports: module.exports,
    localStorage: {
      getItem: () => { reads++; return raw; },
      setItem: (_, value) => { raw = value; },
    },
  });
  return { api: module.exports, reads: () => reads };
}

test('enriches a catalog with one metadata read, preserving server values and saved options', () => {
  const count = 1000;
  const products = Array.from({ length: count }, (_, i) => ({ id: `p-${i}`, code: `PRD-${i}`, name: `Product ${i}`, basePrice: 4 }));
  const meta = Object.fromEntries(products.map((p) => [p.id, { name: 'Old name', basePrice: 3, plu: p.code, tags: 'Retail '.repeat(30), uomRows: [{ uom: 'box', factor: 12 }] }]));
  const h = loadMetadata(JSON.stringify(meta));
  const started = performance.now();
  const result = h.api.enrichProductList(products);
  console.log(`Metadata: ${count} products in ${(performance.now() - started).toFixed(1)} ms; ${h.reads()} storage reads`);
  assert.equal(result.length, count);
  assert.equal(result[999].name, 'Product 999');
  assert.equal(result[999].basePrice, 4);
  assert.equal(result[999].plu, 'PRD-999');
  assert.equal(result[999].uomRows[0].factor, 12);
  assert.equal(h.reads(), 1);
});

test('standalone enrichment and updates use current metadata', () => {
  const h = loadMetadata('{}');
  h.api.saveProductExtendedMeta('p-1', { code: 'PRD-1', plu: '12345' });
  assert.equal(h.api.enrichProductWithMeta({ id: 'p-1' }).plu, '12345');
  assert.equal(h.api.enrichProductWithMeta({ code: 'PRD-1' }).plu, '12345');
  h.api.saveProductExtendedMeta('p-1', { plu: '67890' });
  assert.equal(h.api.enrichProductList([{ id: 'p-1' }])[0].plu, '67890');
});

test('empty, malformed, and unavailable metadata do not prevent catalog loading', () => {
  for (const raw of [null, 'invalid json', 'null', '[]']) {
    const h = loadMetadata(raw);
    assert.equal(h.api.enrichProductList([{ id: 'p-1', name: 'Product' }])[0].name, 'Product');
  }
  assert.equal(loadMetadata('{}').api.enrichProductList(null).length, 0);
});
