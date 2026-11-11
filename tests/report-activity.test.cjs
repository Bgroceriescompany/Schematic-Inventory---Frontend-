const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const moduleUnderTest = { exports: {} };
vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils/reportData.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text,
  { module: moduleUnderTest, exports: moduleUnderTest.exports });
const { loadReportMovements, buildIssueDocuments, buildTransferActivity } = moduleUnderTest.exports;
const movement = { id: 'MOV-1', type: 'ISSUE', refDoc: 'DED-1', productId: 'p1', productSku: 'COFFEE', productName: 'Coffee', qty: 3, fromLocationCode: 'S1', fromLocationArea: 'STORE', createdAt: '2026-10-30T09:30:00', userId: 'staff', reason: 'Internal use' };

test('goods issues include confirmed deductions and damage when legacy documents are empty', () => {
  const rows = buildIssueDocuments([], [movement, { ...movement, id: 'MOV-2', type: 'DAMAGE', refDoc: 'DED-2' }, { ...movement, id: 'receive', type: 'RECEIVE' }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].code, 'DED-1');
  assert.equal(rows[0].date, movement.createdAt);
  assert.equal(rows[0].location, 'S1');
  assert.equal(rows[0].issuedBy, 'staff');
  assert.equal(rows[0].lines[0].name, 'Coffee');
  assert.equal(rows[0].lines[0].qty, 3);
});

test('local deduction history is visible without duplicating its server movement or audit post', () => {
  const local = { id: 'local-1', movementId: 'MOV-1', operationType: 'DEDUCT', quantity: -3, productSku: 'COFFEE', timestamp: movement.createdAt };
  const audit = { ...local, id: 'audit-1', type: 'DEDUCT', operationType: undefined };
  assert.equal(buildIssueDocuments([], [movement], [local, audit]).length, 1);
  const rows = buildIssueDocuments([], [], [local, audit]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].lines[0].qty, 3);
  assert.equal(rows[0].date, movement.createdAt);
});

test('legacy issue documents retain their lines and suppress matching ledger duplicates', () => {
  const doc = { id: 'legacy', issueNumber: 'DED-1', requestDate: movement.createdAt, requestedBy: 'manager', lines: [{ productSku: 'COFFEE', productName: 'Coffee', issuedQty: 3 }] };
  const rows = buildIssueDocuments([doc], [movement]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].code, 'DED-1');
  assert.equal(rows[0].issuedBy, 'manager');
  assert.equal(rows[0].lines[0].qty, 3);
});

test('all batch lines remain in a multi-batch deduction', () => {
  const rows = buildIssueDocuments([], [movement, { ...movement, id: 'MOV-2', qty: 2 }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].lines.reduce((sum, row) => sum + row.qty, 0), 5);
});

test('transfer activity excludes issues, inbound receipts and assignments and deduplicates cached transfers', () => {
  const transfer = { ...movement, id: 'TRANSFER-1', type: 'TRANSFER', refDoc: 'TR-1', toLocationCode: 'S2', qty: 5 };
  const rows = buildTransferActivity([movement, transfer], [
    { id: 'local', operationType: 'TRANSFER', docCode: 'TR-1', productSku: 'COFFEE', quantity: 5 },
    { id: 'deduct', operationType: 'DEDUCT', quantity: -2 },
    { id: 'inbound', type: 'REFILL', refillType: 'WAREHOUSE_INBOUND', quantity: 20 },
    { id: 'assign', refillType: 'ASSIGN_PRODUCT' },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].quantityRefilled, 5);
  assert.equal(rows[0].locationCode, 'S2');
  assert.equal(rows[0].sourceLocation, 'S1');
});

test('movement history loads every page and rejects incomplete or failed responses', async () => {
  const pages = [];
  const rows = await loadReportMovements(async ({ page, size }) => {
    pages.push(page);
    assert.equal(size, 200);
    return { data: { content: [{ ...movement, id: `MOV-${page}` }], totalPages: 3, last: page === 2 } };
  });
  assert.deepEqual(pages, [0, 1, 2]);
  assert.equal(rows.length, 3);
  await assert.rejects(loadReportMovements(async () => ({ success: false, data: [] })), /Could not load/);
  await assert.rejects(loadReportMovements(async () => ({ data: { content: [], last: false, totalPages: 2 } })), /Incomplete/);
});
