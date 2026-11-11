const { test } = require('node:test');
const assert = require('node:assert/strict');
const { transformSync, buildSync } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function harness(stockFails = false) {
  const states = [], refs = [], effects = [];
  let cursor = 0, refCursor = 0, exported;
  const jsx = (type, props) => ({ type, props: props || {} });
  const react = {
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
    useRef(initial) { const i = refCursor++; return refs[i] ||= { current: initial }; },
    useMemo: fn => fn(), useEffect: fn => effects.push(fn),
  };
  const helper = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils/productLocationStock.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: helper, exports: helper.exports });
  const stockRows = [
    { productId: 'one', productSku: 'SKU1', locationArea: 'WAREHOUSE', locationCode: 'WH1', qty: 8 },
    { productId: 'one', productSku: 'SKU1', locationArea: 'STORE', locationCode: 'MS1', qty: 2 },
    { productId: 'two', locationArea: 'STOCK_ROOM', locationCode: 'SR1', qty: 5 },
  ];
  const imports = {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-router-dom': { Link: 'a', useNavigate: () => () => {} }, xlsx: {},
    '../../../context/LanguageContext': { useLanguage: () => ({ lang: 'en' }) },
    '../../../context/ThemeContext': { useTheme: () => ({ isDark: false }) },
    '../../../context/NotificationContext': { useNotifications: () => ({ addNotification() {} }) },
    '../../../mapping/roles': { useRoles: () => ({ isRoleAdmin: () => false }) },
    '../../../mapping/auth': { useAuth: () => ({ user: { role: 'STOCK_CONTROLLER' } }) },
    '../../utils/productLocationStock': helper.exports,
    '../../utils/excelImport': {},
    '../../../api/api': {
      adminProductAPI: { getAll: async () => ({ data: [{ id: 'one', code: 'SKU1', name: 'First', onHand: 10, uom: 'pcs' }, { id: 'two', code: 'SKU2', name: 'Second', onHand: 5, uom: 'pcs' }] }) },
      adminLocationCodeAPI: { getAll: async () => ({ data: [{ id: 'wh1', code: 'WH1', area: 'WAREHOUSE', productIds: ['one'] }, { id: 'wh2', code: 'WH2', area: 'WAREHOUSE', productIds: ['two'] }] }) },
      stockAPI: { getOnHand: async () => { if (stockFails) throw Error('offline'); return { data: { content: stockRows, last: true } }; } },
      receivingAPI: { getStagingInventory: async () => ({ data: [] }) },
    },
    './ProductsQuantitiesSection': {}, './stockStore': {}, './stockUI': { ConfirmModal: 'ConfirmModal' },
    '../../components/ProductStockLocationsModal': { default: 'ProductStockLocationsModal' },
    '../../../components/PageLoader': { PageLoader: 'PageLoader' },
    '../../../utils/excelExport': { exportStyledExcel: data => { exported = data; } },
    '../../../components/CameraBarcodeScannerModal': { CameraBarcodeScannerModal: 'Scanner' },
    './StocksList.css': {}, '../../../data/products': { PRODUCTS: [], CATEGORIES: [], formatPrice: value => String(value) },
  };
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(__dirname, '../src/pages/Stock/StocksList.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, console, window: { addEventListener() {}, removeEventListener() {} },
    require: id => { if (!(id in imports)) throw Error(id); return imports[id]; },
  });
  const flatten = node => Array.isArray(node) ? node.flatMap(flatten) : node && typeof node === 'object' ? [node, ...flatten(node.props?.children)] : [];
  const render = () => { cursor = 0; refCursor = 0; effects.length = 0; return flatten(module.exports.StocksList()); };
  return { render, exported: () => exported, async load() { render(); effects[0](); await new Promise(resolve => setImmediate(resolve)); },
    change(label, value) { render().find(n => n.type === 'select' && n.props['aria-label'] === label).props.onChange({ target: { value } }); },
    export() { render().find(n => n.type === 'button' && n.props.onClick?.name === 'exportCurrent').props.onClick(); return exported; },
  };
}

test('All Products filters area, exact location and export quantities together', async () => {
  const h = harness(); await h.load();
  h.change('Location area', 'WAREHOUSE');
  let result = h.export();
  assert.equal(result.data.length, 1); // Only physically stocked products belong to an area.
  let quantityColumn = result.headers.indexOf('Qty at selected location');
  assert.equal(result.data[0][quantityColumn], 8);
  assert.equal(result.data[0][result.headers.indexOf('Onhand')], 10);
  h.change('Location code', 'WAREHOUSE:WH1');
  result = h.export();
  assert.equal(result.data.length, 1);
  assert.equal(result.summary['Recorded quantity at selection'], '8 pcs');
  h.change('Location area', 'STOCK_ROOM');
  assert.equal(h.render().find(n => n.props['aria-label'] === 'Location code').props.value, 'ALL');
  result = h.export();
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0][quantityColumn], 5);
  h.change('Location area', 'STORE');
  assert.equal(h.export().data[0][quantityColumn], 2);
});
test('unavailable stock never claims assigned products are physically stocked', async () => {
  const h = harness(true); await h.load();
  h.change('Location area', 'WAREHOUSE');
  const result = h.export();
  assert.equal(result.data.length, 0);
  assert.ok(h.render().some(n => n.props.role === 'alert'));
});
