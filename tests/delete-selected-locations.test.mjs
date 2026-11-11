import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteSelectedLocations } from '../src/utils/deleteSelectedLocations.js';

const items = [{ id: 'store', code: 'STORE-1' }, { id: 'room', code: 'SR-1' }, { id: 'warehouse', code: 'WH-1' }];
test('only explicitly selected IDs are deleted, once each, in order', async () => {
  const calls = [];
  const result = await deleteSelectedLocations([items[0], items[2], items[0]], items, () => {}, async id => calls.push(id));
  assert.deepEqual(calls, ['store', 'warehouse']);
  assert.deepEqual(result.completed, calls);
  assert.deepEqual(result.remaining, []);
});
test('a permission rejection anywhere in the selection prevents every deletion', async () => {
  const calls = [];
  const result = await deleteSelectedLocations(items, items, item => { if (item.id === 'room') throw new Error('Not permitted'); }, async id => calls.push(id));
  assert.deepEqual(calls, []);
  assert.equal(result.error, 'Not permitted');
  assert.equal(result.remaining.length, 3);
});
test('partial failure stops the batch and retry only deletes the remaining IDs', async () => {
  const calls = [];
  const result = await deleteSelectedLocations(items, items, () => {}, async id => { calls.push(id); if (id === 'room') throw new Error('Stock prevents deletion'); });
  assert.deepEqual(calls, ['store', 'room']);
  assert.deepEqual(result.completed, ['store']);
  assert.deepEqual(result.remaining.map(item => item.id), ['room', 'warehouse']);
  const retry = [];
  await deleteSelectedLocations(result.remaining, items.slice(1), () => {}, async id => retry.push(id));
  assert.deepEqual(retry, ['room', 'warehouse']);
});
test('stale selection and empty selection never issue unintended requests', async () => {
  const calls = [];
  const stale = await deleteSelectedLocations(items, items.slice(1), () => {}, async id => calls.push(id));
  assert.ok(stale.error);
  const empty = await deleteSelectedLocations([], items, () => {}, async id => calls.push(id));
  assert.equal(empty.error, '');
  assert.deepEqual(calls, []);
});

test('bulk adapter receives only preflighted IDs and preserves failed selections', async () => {
  const calls = [];
  const batch = async ids => { calls.push(ids); return { completed: ['store'], error: 'Location has stock' }; };
  const result = await deleteSelectedLocations(items.slice(0, 2), items, () => {}, null, batch);
  assert.deepEqual(calls, [['store', 'room']]);
  assert.deepEqual(result.remaining, [items[1]]);
  await deleteSelectedLocations(items, items, () => { throw Error('Not allowed'); }, null, batch);
  assert.equal(calls.length, 1);
});
