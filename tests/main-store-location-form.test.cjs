const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const moduleApi = { exports: {} };
vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils/mainStoreLocationForm.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text,
  { module: moduleApi, exports: moduleApi.exports });
const { mainStoreTemplateForm, workbookLocationCode, validateMainStoreCode } = moduleApi.exports;
const defaults = { store: 'BG01', zone: 'GRC', aisle: 'A01', side: 'L', bay: 'B01', shelf: 'S01', position: 'P01' };

for (const [code, expected] of [['R1-A1-A', 'R1-A1-B'], ['DAI1-A1A', 'DAI1-A1B'], ['FRZ2-B3A', 'FRZ2-B3B'], ['CH1-A', 'CH1-B']]) {
  test(`new location follows ${code} without copying assignments or overwriting the template`, () => {
    const source = { id: 'existing', code, area: 'STORE', zone: 'DRINK', categoryEn: 'Drinks', categoryKm: 'ភេសជ្ជៈ', linkedStockRoom: 'R1-G1-S1', productId: 'p' };
    const result = mainStoreTemplateForm(source, [source], defaults);
    assert.equal(result.code, expected);
    assert.equal(result.barcode, expected);
    assert.equal(result.zone, 'DRINK');
    assert.equal(result.categoryDesc, 'Drinks');
    assert.equal(result.id, null);
    assert.equal(result.productId, undefined);
    assert.equal(result.linkedStockRoom, '');
    assert.equal(workbookLocationCode(result), expected);
    assert.equal(source.code, code);
  });
}
test('legacy template preserves BE bays and advances to an unused position', () => {
  const source = { code: 'BG01-GRC-A01-L-BE01-S02-P02', area: 'STORE' };
  const result = mainStoreTemplateForm(source, [source], defaults);
  assert.equal(result.code, 'BG01-GRC-A01-L-BE01-S02-P03');
  assert.equal(result.bay, 'BE01');
  assert.equal(result.codeFormat, 'standard');
});
test('equivalent padded codes, cross-area duplicates and invalid coordinates are rejected', () => {
  const items = [{ id: 'a', code: 'R1-A01-A', area: 'STORE' }];
  assert.throws(() => validateMainStoreCode('r1-a1-a', items), /already exists/);
  assert.equal(validateMainStoreCode('r1-a1-a', items, 'a'), 'R1-A1-A');
  assert.throws(() => validateMainStoreCode('R1-G1-S1', []), /Main Store/);
  assert.throws(() => validateMainStoreCode('R1-A0-A', []), /at least 1/);
  assert.equal(mainStoreTemplateForm(items[0], items, defaults).code, 'R1-A01-B');
});
