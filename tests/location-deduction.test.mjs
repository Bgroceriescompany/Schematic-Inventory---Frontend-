import test from 'node:test';
import assert from 'node:assert/strict';
import { executeLocationDeduction } from '../src/services/locationDeduction.js';
import { roleChangeSummary } from '../src/utils/roleActivity.js';

const input = { productId: 'P1', locationId: 'WH1', qty: 4, refDoc: 'TEST', reason: 'Internal issue' };
test('deduction checks the selected location across all batches before posting a quantity delta', async () => {
  const calls = [];
  const result = await executeLocationDeduction(input, {
    getOnHand: async params => { calls.push(params); return { data: { content: [{ qty: 2 }, { qty: 3 }], last: true } }; },
    submit: async body => { assert.deepEqual(body, input); return { success: true, data: { id: 'MOV1' } }; },
  });
  assert.equal(result.before, 5); assert.equal(result.after, 1);
  assert.equal(calls[0].locationId, 'WH1'); assert.equal(calls[0].productId, 'P1');
});
test('insufficient or unreadable stock never submits a deduction', async () => {
  let submitted = false;
  await assert.rejects(executeLocationDeduction(input, {
    getOnHand: async () => ({ data: { content: [{ qty: 3 }], last: true } }),
    submit: async () => { submitted = true; },
  }), /Only 3/);
  assert.equal(submitted, false);
  await assert.rejects(executeLocationDeduction(input, { getOnHand: async () => { throw Error('offline'); }, submit() { submitted = true; } }), /offline/);
  assert.equal(submitted, false);
});
test('backend rejection never becomes a confirmed local deduction', async () => {
  await assert.rejects(executeLocationDeduction(input, {
    getOnHand: async () => ({ data: { content: [{ qty: 8 }], last: true } }),
    submit: async () => ({ success: false, message: 'Stock changed; retry' }),
  }), /Stock changed/);
});
test('role notifications include changed module and feature permissions without unchanged noise', () => {
  const before = { name: 'Warehouse', description: '', permissions: { modules: { stock: 'READ' }, features: { stock_edit: 'NO_ACCESS', view: 'READ' } } };
  const after = { ...before, permissions: { modules: { stock: 'MODIFY' }, features: { stock_edit: 'MODIFY', view: 'READ' } } };
  const summary = roleChangeSummary(before, after, [{ id: 'stock', name: 'Stock', features: [{ id: 'stock_edit', name: 'Edit stock' }] }]);
  assert.match(summary, /Stock: READ → MODIFY/); assert.match(summary, /Edit stock: NO_ACCESS → MODIFY/);
  assert.doesNotMatch(summary, /view/);
});
