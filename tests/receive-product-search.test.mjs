import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchReceiveProducts } from '../src/utils/receiveProductSearch.js';
const products = [
  { id: 1, nameEn: 'Green Tea Bottle', sku: 'TEA-001', barcode: '001234' },
  { id: 2, name: { en: 'Green Coffee', kh: 'កាហ្វេ' }, code: 'COF-2' },
  { id: 3, nameEn: 'Something 001234', code: 'OTHER' },
];
test('receive search matches nameEn, Khmer, multiword queries, SKU and barcode', () => {
  for (const query of ['green bottle', 'TEA-001', '  GREEN tea ']) assert.equal(searchReceiveProducts(products, query)[0].id, 1);
  assert.equal(searchReceiveProducts(products, 'កាហ្វេ')[0].id, 2);
  assert.equal(searchReceiveProducts(products, '001234')[0].id, 1);
});
test('receive search excludes added products and has honest empty results', () => {
  assert.deepEqual(searchReceiveProducts(products, 'tea', [{ productId: '1' }]), []);
  assert.equal(searchReceiveProducts(products, '', [{ productId: 2 }]).length, 2);
  assert.deepEqual(searchReceiveProducts(products, 'missing'), []);
});
