import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLocationIndex, indexBy } from '../src/utils/locationIndex.js';

test('location indexes preserve first matches, hierarchy order and mapping precedence', () => {
  const db = {
    zones: [{ id: 'z' }], tables: [{ id: 't', zoneId: 'z' }],
    floors: [{ id: 'f', tableId: 't' }],
    blocks: [{ id: 'b2', floorId: 'f' }, { id: 'b1', floorId: 'f' }, { id: 'orphan', floorId: 'missing' }],
    products: [{ id: 'p', name: 'first' }, { id: 'p', name: 'second' }],
    mappings: [{ storeBlockId: 'b1', stockBlockId: 'b2', code: 'first' }, { storeBlockId: 'b2', code: 'second' }],
  };
  const before = JSON.stringify(db);
  const index = buildLocationIndex(db);
  assert.deepEqual(index.blocksByZone.get('z'), db.blocks.slice(0, 2));
  assert.deepEqual(index.blocksByFloor.get('f'), db.blocks.slice(0, 2));
  assert.equal(index.products.get('p'), db.products[0]);
  for (const block of db.blocks) {
    assert.equal(index.mappings.get(block.id), db.mappings.find(m => m.storeBlockId === block.id || m.stockBlockId === block.id));
  }
  assert.equal(JSON.stringify(db), before);
  assert.equal(indexBy([null, ...db.products], 'id').get('p'), db.products[0]);
});

test('indexes follow refreshed data without retaining deleted records', () => {
  const old = buildLocationIndex({ products: [{ id: 'p', name: 'old' }] });
  const next = buildLocationIndex({ products: [{ id: 'q', name: 'new' }] });
  assert.equal(old.products.get('p').name, 'old');
  assert.equal(next.products.has('p'), false);
  assert.equal(next.products.get('q').name, 'new');
});
