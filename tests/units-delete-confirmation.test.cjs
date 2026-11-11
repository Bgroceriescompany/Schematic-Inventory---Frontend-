const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

function setup(deleteRequest = async () => ({ success: true })) {
  const unit = { id: 'unit-1', code: 'UN-0001', description: 'Kilogram', active: true };
  const states = [[unit]];
  let cursor = 0;
  const calls = [];
  const mod = { exports: {} };
  const source = fs.readFileSync(require.resolve('../src/pages/Stock/Units.jsx'), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' }).code, {
    module: mod, exports: mod.exports, document: { body: {} },
    require(id) {
      if (id === 'react') return {
        useState(initial) {
          const index = cursor++;
          if (!(index in states)) states[index] = initial;
          return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
        },
        useCallback: fn => fn, useEffect() {},
      };
      if (id === 'react-dom') return { createPortal: element => element };
      if (id.includes('LanguageContext')) return { useLanguage: () => ({ lang: 'en' }) };
      if (id.includes('ThemeContext')) return { useTheme: () => ({ isDark: false }) };
      if (id.endsWith('/api')) return {
        adminUnitAPI: { getAll: async () => ({ data: [] }), delete: id => { calls.push(id); return deleteRequest(); } },
        adminProductAPI: { getAll: async () => ({ data: [] }) },
      };
      if (id === './stockUI') return Object.fromEntries(['SectionShell', 'Field', 'TextInput', 'PrimaryButton', 'GhostButton', 'Modal', 'Pill', 'ConfirmModal'].map(name => [name, name]));
      if (id.endsWith('.css')) return {};
      return require(id);
    },
  });
  function render() { cursor = 0; return mod.exports.Units(); }
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of [node.props?.children].flat(Infinity)) {
      const found = find(child, predicate);
      if (found) return found;
    }
    return null;
  }
  const modal = () => find(render(), node => node.type === 'ConfirmModal');
  const open = () => find(render(), node => node.type === 'button' && node.props['aria-label'] === 'Delete').props.onClick();
  return { open, modal, calls };
}

test('unit delete opens an identified confirmation and cancel never deletes', () => {
  const app = setup();
  app.open();
  assert.deepEqual(app.calls, []);
  assert.match(app.modal().props.message, /UN-0001.*Kilogram/);
  assert.equal(app.modal().props.confirmText.en, 'Confirm Delete');
  app.modal().props.onClose();
  assert.equal(app.modal(), null);
  assert.deepEqual(app.calls, []);
});

test('only confirmation deletes, and dismissal and repeat confirmation are blocked while pending', async () => {
  let finish;
  const app = setup(() => new Promise(resolve => { finish = resolve; }));
  app.open();
  const pending = app.modal().props.onConfirm();
  assert.equal(app.modal().props.loading, true);
  app.modal().props.onClose();
  await app.modal().props.onConfirm();
  assert.ok(app.modal());
  assert.deepEqual(app.calls, ['unit-1']);
  finish({ success: true });
  await pending;
  assert.equal(app.modal(), null);
});

test('failed deletion keeps the popup open with an error and allows retry', async () => {
  const app = setup(async () => { throw new Error('Unit is used by a product'); });
  app.open();
  await app.modal().props.onConfirm();
  assert.equal(app.modal().props.loading, false);
  assert.match(app.modal().props.message, /Unit is used by a product/);
});
