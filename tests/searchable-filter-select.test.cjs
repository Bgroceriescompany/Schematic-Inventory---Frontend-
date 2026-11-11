const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('esbuild');

function setup() {
  const slots = [];
  let cursor = 0;
  const hooks = {
    Children: React.Children,
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }];
    },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useMemo: fn => fn(), useEffect() {}, useId: () => 'options',
  };
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/components/SearchableFilterSelect.jsx'), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'cjs' }).code, {
    module, exports: module.exports, window: { innerWidth: 1024, innerHeight: 768 }, document: { body: {} },
    require: name => name === 'react' ? hooks : name === 'react-dom' ? { createPortal: node => node } : name === 'react/jsx-runtime' ? require(name) : {},
  });
  let value = 'ALL';
  const changes = [];
  const options = [React.createElement('option', { value: 'ALL', key: 'all' }, 'All categories'),
    React.createElement('option', { value: 'GRC', key: 'g' }, ['Groceries', ' • ', 'គ្រឿងទេស']),
    React.createElement('option', { value: 'DRK', key: 'd' }, 'Drinks')];
  const render = () => {
    cursor = 0;
    return module.exports.default({ value, onChange: event => { value = event.target.value; changes.push(value); }, children: options, label: 'Category' });
  };
  const trigger = node => node.props.children[0];
  const panel = node => node.props.children[1];
  const input = node => panel(node).props.children[0].props.children[0];
  const list = node => panel(node).props.children[2];
  const open = () => {
    const node = render();
    trigger(node).ref.current = { focus() {}, getBoundingClientRect: () => ({ left: 20, top: 20, bottom: 60, width: 250 }) };
    trigger(node).props.onClick();
    return render();
  };
  return { render, trigger, panel, input, list, open, changes };
}

test('dropdown searches codes and bilingual labels, then preserves the original filter value', () => {
  const h = setup();
  let node = h.open();
  assert.equal(h.list(node).props.children.length, 3);
  for (const term of ['grc', 'GROCERIES', 'គ្រឿងទេស']) {
    h.input(node).props.onChange({ target: { value: term } });
    node = h.render();
    assert.equal(h.list(node).props.children.length, 1);
  }
  h.list(node).props.children[0].props.onClick();
  assert.deepEqual(h.changes, ['GRC']);
  assert.equal(h.trigger(h.render()).props['aria-expanded'], false);
  node = h.open();
  assert.equal(h.input(node).props.value, '');
  h.panel(node).props.children[1].props.onClick();
  assert.deepEqual(h.changes, ['GRC', 'ALL']);
});

test('no-match Enter and Escape do not change filters; arrows and Enter select an option', () => {
  const h = setup();
  let node = h.open();
  h.input(node).props.onChange({ target: { value: 'no such category' } });
  node = h.render();
  assert.equal(h.list(node).props.children.length, 0);
  const key = key => ({ key, preventDefault() {}, stopPropagation() {} });
  h.panel(node).props.onKeyDown(key('Enter'));
  assert.deepEqual(h.changes, []);
  h.panel(node).props.onKeyDown(key('Escape'));
  assert.equal(h.trigger(h.render()).props['aria-expanded'], false);
  node = h.open();
  h.panel(node).props.onKeyDown(key('ArrowDown'));
  node = h.render();
  h.panel(node).props.onKeyDown(key('Enter'));
  assert.deepEqual(h.changes, ['GRC']);
});
