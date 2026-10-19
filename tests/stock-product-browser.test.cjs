const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');
function load(file, loader='js') {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve(file), 'utf8'), {loader, format:'cjs'}).code, { module, exports:module.exports, require:()=>({}) });
  return module.exports;
}
const { productsAtStockLocation } = load('../src/hooks/useLocationStock.js');
const { filterBrowserProducts } = load('../src/pages/Stock/ProductBrowser.jsx', 'jsx');
test('location views use current ledger identity and sum batches despite stale mapping IDs', () => {
  const rows = [{productId:'new', productSku:'SKU1', productNameEn:'Coffee', locationCode:'WH1', qty:2}, {productId:'new', productSku:'SKU1', locationCode:'WH1', qty:1}, {productId:'other',locationCode:'WH1',qty:0},{productId:'new',locationCode:'SR1',qty:8}];
  const result = productsAtStockLocation(rows, [{id:'old',sku:'SKU1',stock:999},{id:'new',sku:'SKU1',nameEn:'Coffee',image:'photo',unit:'PACK'}], ' wh1 ');
  assert.equal(result.length,1); assert.equal(result[0].id,'new'); assert.equal(result[0].stock,3); assert.equal(result[0].onHand,3); assert.equal(result[0].unit,'PACK'); assert.equal(result[0].imageUrl,'photo');
  assert.equal(productsAtStockLocation(rows, [], 'EMPTY').length,0);
});
test('product browser combines text, barcode, category, unit and real source availability', () => {
  const products=[{id:'a',nameEn:'White Coffee',sku:'SKU1',barcode:'00123',category:'Drinks',unit:'PACK'}, {id:'b',nameEn:'Black Coffee',sku:'SKU2',barcode:'00999',category:'Drinks',unit:'UNIT'}];
  const balances = new Map([['a',3],['b',0]]);
  assert.equal(filterBrowserProducts(products,{query:'white cof',category:'Drinks',unit:'PACK',availability:'available'},balances)[0].id,'a');
  assert.equal(filterBrowserProducts(products,{query:'00123',field:'barcode'},balances)[0].id,'a');
  assert.equal(filterBrowserProducts(products,{availability:'available'},null).length,0);
  assert.equal(filterBrowserProducts(products,{availability:'empty'},balances)[0].id,'b');
  assert.equal(filterBrowserProducts(products,{sort:'quantity'},balances)[0].id,'a');
});
