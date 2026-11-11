const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');
function mount({ reject = false } = {}) {
  const state = [], calls = { receipts: [], posted: [], labels: [] }; let cursor = 0, tree;
  const react = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(value) { const i = cursor++; if (!(i in state)) state[i] = typeof value === 'function' ? value() : value; return [state[i], v => { state[i] = typeof v === 'function' ? v(state[i]) : v; }]; },
    useRef(value) { const i = cursor++; return state[i] ||= { current: value }; }, useEffect() {} };
  const searchModule = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/utils/receiveProductSearch.js'), 'utf8'), { format: 'cjs' }).code, { module: searchModule, exports: searchModule.exports });
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/pages/Stock/ReceiveProductsCreate.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs' }).code, {
    React: react, module, exports: module.exports, crypto: require('node:crypto'), console,
    document: {}, window: { dispatchEvent() {} }, CustomEvent: class {},
    localStorage: { getItem: () => null, setItem: (key, value) => calls.labels.push(JSON.parse(value)) },
    require: id => id.endsWith('receiveProductSearch') ? searchModule.exports : id === 'react' ? react : id.includes('LanguageContext') ? { useLanguage: () => ({ lang: 'en' }) } : id.includes('ThemeContext') ? { useTheme: () => ({ isDark: false }) } : id.endsWith('/api') ? {
      receivingAPI: { receiveBatchIntoStaging: async rows => { calls.receipts.push(rows); if (reject) throw Error('Receipt rejected'); return { success: true, data: rows }; } }
    } : id.endsWith('stockUI') ? { PrimaryButton: 'PrimaryButton', GhostButton: 'GhostButton', Pill: 'Pill' } : {}
  });
  const render = () => { cursor = 0; tree = module.exports.ReceiveProductsCreate({ products: [{ id: 'p1', name: 'Test product', barcode: '123456', standardCost: 2 }], onPosted: doc => calls.posted.push(doc), onClose() {} }); };
  const nodes = () => { const out = []; function walk(n) { if (Array.isArray(n)) return n.forEach(walk); if (n && typeof n === 'object') { out.push(n); walk(n.props?.children); } } walk(tree); return out; };
  render();
  const search = () => nodes().find(n => n.type === 'input' && n.props.id === 'receive-product-search');
  search().props.onFocus(); render();
  search().props.onKeyDown({ key: 'Enter', preventDefault() {} }); render();
  nodes().find(n => n.props?.['aria-label'] === 'Quantity for Test product').props.onChange({ target: { value: '3' } }); render();
  return { calls, render, nodes, save: () => nodes().find(n => n.type === 'PrimaryButton').props.onClick() };
}
test('simplified receipt submits stock with an automatic date and no fabricated outlet or planned area', async () => {
  const h = mount(); await Promise.all([h.save(), h.save()]);
  assert.equal(h.calls.receipts.length, 1); assert.equal(h.calls.receipts[0][0].qty, 3);
  assert.equal(h.calls.posted.length, 1); const doc = h.calls.posted[0];
  assert.equal(doc.location, 'RECEIVING-STAGE'); assert.match(doc.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(doc.outlet, undefined); assert.equal(doc.plannedLocation, undefined);
  assert.equal(h.calls.labels[0].length, 3);
});
test('receipt rejection keeps the form open and never reports stock received or creates labels', async () => {
  const h = mount({ reject: true }); await h.save(); h.render();
  assert.equal(h.calls.posted.length, 0); assert.equal(h.calls.labels.length, 0);
  await h.save(); assert.equal(h.calls.receipts.length, 2);
});

