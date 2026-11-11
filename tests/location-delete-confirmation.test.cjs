const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const page = fs.readFileSync(path.join(__dirname, '../src/pages/LocationsPage.jsx'), 'utf8');
function deletionHarness(deleteHierarchyEntity) {
  const messages = [];
  const context = {
    useRef: value => ({ current: value }),
    pendingDelete: { fn: () => {} }, deleteHierarchyEntity,
    setDeleting() {}, setDeleteError() {}, setSelectedBlock() {},
    setPendingDelete() {}, setMsg: message => messages.push(message), isKh: false,
  };
  vm.createContext(context);
  const start = page.indexOf('  const deleteInFlight = useRef(false);');
  const end = page.indexOf('  const zones = useMemo(', start);
  vm.runInContext(page.slice(start, end) + '\nthis.submit = performDelete;', context);
  return { ...context, messages };
}

test('rapid delete confirmations make one request and show one success message', async () => {
  let finish;
  let calls = 0;
  const h = deletionHarness(() => {
    calls++;
    return new Promise(resolve => { finish = resolve; });
  });
  const first = h.submit();
  await h.submit();
  await h.submit();
  assert.equal(calls, 1);
  finish();
  await first;
  assert.equal(h.messages.length, 1);
  assert.equal(h.messages[0].kind, 'success');
});

test('a failed deletion reports one error and allows an explicit retry', async () => {
  let calls = 0;
  const h = deletionHarness(async () => {
    if (++calls === 1) throw new Error('Server rejected deletion');
  });
  await h.submit();
  assert.equal(h.messages.length, 1);
  assert.equal(h.messages[0].text, 'Server rejected deletion');
  await h.submit();
  assert.equal(calls, 2);
  assert.equal(h.messages[1].kind, 'success');
});

test('slot delete delegates to the Locations confirmation without a browser popup', () => {
  const detail = fs.readFileSync(path.join(__dirname, '../src/components/LocationDetailModal.jsx'), 'utf8');
  const handler = detail.match(/onClick=\{\(\) => \{\s*(onDelete\(block.id, fullLocCode\);)\s*\}\}/);
  assert.ok(handler, 'slot delete should only request the parent confirmation');
  const calls = [];
  vm.runInNewContext(handler[1], {
    onDelete: (...args) => calls.push(args), block: { id: 'slot-1' }, fullLocCode: 'S1',
  });
  assert.deepEqual(calls, [['slot-1', 'S1']]);
});
