const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const XLSX = require('xlsx');
function load(file) {
  const mod = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils', file)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: mod, exports: mod.exports, require, Buffer, TextDecoder, Uint8Array, ArrayBuffer });
  return mod.exports;
}
const { readImportTable, readImportWorkbook, readImportBuffer } = load('excelImport.js');
const { buildStockReport, summarizeStock } = load('stockReport.js');
const aliases = { sku: 'sku', name: 'name', productname: 'name', barcode: 'barcode' };
function book(rows) { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Products'); return wb; }
test('banner rows and blank lines preserve Excel row numbers and zero-prefixed barcodes', () => {
  const result = readImportTable(book([['Catalog'], [], ['SKU', 'Name', 'Barcode'], [], ['01', 'Rice', '000123']]), aliases);
  assert.equal(result.rowNumbers[0], 5);
  assert.equal(result.rows[0][2], '000123');
});
test('duplicate mapped headers and ambiguous worksheets fail before writes', () => {
  assert.throws(() => readImportTable(book([['Name', 'Product Name'], ['a', 'b']]), aliases), /duplicate/);
  const wb = book([['SKU', 'Name'], ['1', 'Rice']]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['SKU', 'Name'], ['2', 'Tea']]), 'Other');
  assert.throws(() => readImportTable(wb, aliases), /Multiple data sheets/);
});
test('workbook errors identify exact sheet and cell', () => {
  const wb = book([['SKU', 'Name'], ['1', 'Rice']]); wb.Sheets.Products.B2 = { t: 'e', v: 23 };
  assert.throws(() => readImportWorkbook(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })), /Products.*B2/);
});
test('file validation rejects wrong extensions, empty and oversized files', async () => {
  await assert.rejects(readImportBuffer({ name: 'data.pdf', size: 1 }), /Choose an Excel/);
  await assert.rejects(readImportBuffer({ name: 'data.xlsx', size: 0 }), /empty/);
  await assert.rejects(readImportBuffer({ name: 'data.xlsx', size: 21 * 1024 * 1024 }), /20 MB/);
});
test('area reports preserve batches and explicit warehouse areas without invented cost', () => {
  const rows = buildStockReport([
    { productId: 'p1', locationId: 'wh', qty: 5 },
    { productId: 'p1', locationId: 'wh', qty: 0 },
    { productId: 'p2', locationCode: 'SR-01', qty: 7 },
    { productId: 'p1', locationCode: 'MAIN', locationArea: 'STORE', qty: 2 },
  ], [{ id: 'p1', averageCost: 0, name: 'Rice' }], [{ id: 'wh', code: 'SR-LEGACY', area: 'WAREHOUSE' }]);
  assert.equal(rows[0].area, 'WAREHOUSE'); assert.equal(rows[1].qty, 0);
  assert.equal(rows[2].area, 'STOCK_ROOM'); assert.equal(rows[2].value, null);
  const totals = summarizeStock(rows); assert.equal(totals.qty, 14); assert.equal(totals.products, 2); assert.equal(totals.missing, 1);
});
