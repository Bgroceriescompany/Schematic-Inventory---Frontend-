const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

test('delete confirmation uses a top-layer modal and Escape cancels without confirming', () => {
  let effect;
  let shown = 0, closed = 0, canceled = 0, confirmed = 0, focused = 0;
  const ref = { current: { showModal: () => shown++, close: () => closed++ } };
  const react = { useRef: () => ref, useId: () => 'test-title', useEffect: fn => { effect = fn; } };
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/components/DeleteConfirmationDialog.jsx'), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'cjs' }).code, {
    module, exports: module.exports, document: { body: {}, activeElement: { focus: () => focused++ } },
    require: name => name === 'react' ? react : name === 'react-dom' ? { createPortal: node => node } : name === 'react/jsx-runtime' ? require(name) : {},
  });
  const Component = module.exports.default;
  const props = { open: true, onClose: () => canceled++, onConfirm: () => confirmed++ };
  const node = Component(props);
  const cleanup = effect();
  assert.equal(node.type, 'dialog');
  assert.equal(shown, 1);
  let prevented = false;
  node.props.onCancel({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(canceled, 1);
  assert.equal(confirmed, 0);
  const busy = Component({ ...props, busy: true });
  busy.props.onCancel({ preventDefault() {} });
  assert.equal(canceled, 1);
  assert.equal(busy.props.children[2].props.children[1].props.disabled, true);
  cleanup();
  assert.equal(closed, 1);
  assert.equal(focused, 1);
});
