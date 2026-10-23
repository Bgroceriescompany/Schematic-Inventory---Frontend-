const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

const key = 'store_mapping_audit_posts_v3';
const alice = { id: 7, username: 'alice', fullName: 'Alice Operator', role: 'SHELF_STAFF' };
const bob = { id: 8, username: 'bob', fullName: 'Bob Controller', role: 'STOCK_CONTROLLER' };
function harness(stored = {}) {
  const storage = new Map(Object.entries(stored));
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src/services/auditService.js'), 'utf8');
  vm.runInNewContext(transformSync(source, { format: 'cjs' }).code, {
    module, exports: module.exports, require: () => ({ exportStyledExcel() {} }),
    localStorage, window: { localStorage, dispatchEvent() {} },
    CustomEvent: class {}, console,
  });
  return { ...module.exports, storage };
}
const activity = { type: 'REFILL', locationCode: 'R1-G1-S1', productSku: 'SKU-1', quantityBefore: 0, quantityAfter: 2 };

test('new and empty feeds never fabricate sample people or activity', () => {
  for (const stored of [{}, { [key]: '[]' }, { [key]: '{broken' }]) {
    assert.equal(harness(stored).getAuditPosts().length, 0);
  }
});

test('legacy sample cleanup preserves genuine activity and original authors', () => {
  const real = { ...activity, id: 'AUD-real', author: alice };
  const h = harness({ [key]: JSON.stringify([{ id: 'AUD-8921', author: bob }, real]) });
  const posts = h.getAuditPosts();
  assert.equal(posts.length, 1);
  assert.equal(posts[0].author.fullName, alice.fullName);
  assert.equal(JSON.parse(h.storage.get(key)).length, 1);
});

test('session identity overrides supplied author and does not change on a later login', () => {
  const h = harness({ store_mapping_user: JSON.stringify(alice) });
  const first = h.createAuditPost({ ...activity, author: bob });
  assert.equal(first.author.fullName, alice.fullName);
  assert.equal(first.author.id, alice.id);
  h.storage.set('store_mapping_user', JSON.stringify(bob));
  const second = h.createAuditPost(activity);
  assert.equal(second.author.fullName, bob.fullName);
  assert.equal(h.getAuditPosts().length, 2, 'different users must not deduplicate each other');
  assert.equal(h.getAuditPosts().find(p => p.id === first.id).author.fullName, alice.fullName);
});

test('missing names use the real username and missing sessions cannot invent a staff member', () => {
  const h = harness();
  assert.equal(h.createAuditPost(activity, { username: 'actual-user' }).author.fullName, 'actual-user');
  assert.throws(() => h.createAuditPost({ ...activity, author: alice }), /Sign in/);
});

test('history uses its saved author, never the current viewer', () => {
  const h = harness({
    store_mapping_user: JSON.stringify(bob),
    bgs_add_product_refill_history: JSON.stringify([
      { id: 'REF-1', author: alice, operator: 'Old fallback', quantity: 2, locationCode: 'R1', timestamp: '2026-10-22T08:00:00Z' },
      { id: 'REF-2', operator: 'Original Operator', quantity: 3, locationCode: 'R2', timestamp: '2026-10-22T08:01:00Z' },
    ]),
  });
  assert.equal(h.getAuditPosts().find(p => p.id === 'REF-1').author.fullName, alice.fullName);
  assert.equal(h.getAuditPosts().find(p => p.id === 'REF-2').author.fullName, 'Original Operator');
});
