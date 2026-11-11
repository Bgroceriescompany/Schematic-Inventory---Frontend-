const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');
const runtime = require('react/jsx-runtime');

async function harness(remove = async () => {}) {
  const service = await import('../src/utils/deleteSelectedLocations.js');
  const slots = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
  };
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/hooks/useLocationDeletion.jsx'), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'cjs' }).code,
    { module, exports: module.exports, require: name => name === 'react' ? react : name === 'react/jsx-runtime' ? runtime : name.includes('deleteSelectedLocations') ? service : 'dialog' });
  const items = [{ id: 'a', code: 'A' }, { id: 'b', code: 'B' }, { id: 'c', code: 'C' }];
  let filterKey = '';
  const render = () => { cursor = 0; return module.exports.useLocationDeletion({ items, filterKey, canRemove: () => {}, remove, refresh: async () => {} }); };
  const dialog = ui => ui.dialog.props.children.find(child => child?.props?.onConfirm);
  return { items, render, dialog, setFilter: value => { filterKey = value; } };
}

test('select-this-page only checks visible IDs; delete opens a dialog, and cancel sends no writes', async () => {
  const calls = [];
  const h = await harness(async id => calls.push(id));
  let ui = h.render();
  ui.pageCheckbox(h.items.slice(0, 2)).props.onChange({ target: { checked: true } });
  ui = h.render();
  assert.equal(ui.rowCheckbox(h.items[0]).props.checked, true);
  assert.equal(ui.rowCheckbox(h.items[2]).props.checked, false);
  ui.toolbar(h.items).props.children[0].props.onClick();
  ui = h.render();
  assert.equal(h.dialog(ui).props.open, true);
  assert.deepEqual(calls, []);
  h.dialog(ui).props.onClose();
  assert.equal(h.dialog(h.render()).props.open, false);
  assert.deepEqual(calls, []);
});

test('confirmation submits only checked records and ignores rapid repeated clicks', async () => {
  const calls = [];
  let finish;
  const h = await harness(id => { calls.push(id); return new Promise(resolve => { finish = resolve; }); });
  let ui = h.render();
  ui.rowCheckbox(h.items[1]).props.onChange({ target: { checked: true } });
  ui = h.render();
  ui.toolbar(h.items).props.children[0].props.onClick();
  ui = h.render();
  const first = h.dialog(ui).props.onConfirm();
  await h.dialog(ui).props.onConfirm();
  assert.deepEqual(calls, ['b']);
  finish(); await first;
  ui = h.render();
  assert.equal(h.dialog(ui).props.open, false);
  assert.equal(ui.rowCheckbox(h.items[1]).props.checked, false);
});

test('changing filters immediately clears hidden selections', async () => {
  const h = await harness();
  let ui = h.render();
  ui.rowCheckbox(h.items[0]).props.onChange({ target: { checked: true } });
  h.setFilter('another area');
  ui = h.render();
  assert.equal(ui.rowCheckbox(h.items[0]).props.checked, false);
  assert.equal(ui.toolbar(h.items).props.children[0].props.disabled, true);
  h.setFilter('');
  assert.equal(h.render().rowCheckbox(h.items[0]).props.checked, false);
});
