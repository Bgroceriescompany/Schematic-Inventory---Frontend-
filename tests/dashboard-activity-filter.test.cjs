const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildSync, transformSync } = require('esbuild');

function helper(file) {
  const mod = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils', file)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: mod, exports: mod.exports });
  return mod.exports;
}

test('dashboard activity merges saved records without double-counting local movement copies', () => {
  const { buildDashboardActivity } = helper('dashboardActivity.js');
  const posts = buildDashboardActivity(
    [{ id: 'browser-copy', movementId: 'm1', type: 'TRANSFER', createdAt: '2026-11-02T09:00:00', quantityChange: 4 }],
    [{ id: 'a1', type: 'STOCK_AUDIT', createdAt: '2026-11-02T10:00:00', authorFullName: 'Dara' }],
    [{ id: 'm1', type: 'TRANSFER', createdAt: '2026-11-02T09:00:00', qty: 4, userId: 'Sok' }],
  );
  assert.equal(posts.length, 2);
  assert.equal(posts.find(row => row.id === 'm1').type, 'REFILL');
  assert.equal(posts.find(row => row.id === 'm1').quantityChange, 4);
  assert.equal(posts.find(row => row.id === 'a1').author.fullName, 'Dara');
});

test('dashboard omits the removed period controls and keeps today activity', async () => {
  const states = [], effects = [], listeners = new Map();
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const metrics = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/services/auditService.js'), 'utf8'), { format: 'cjs' }).code, { module: metrics, exports: metrics.exports, require: () => ({}), console });
  const dated = (id, createdAt, authorFullName) => ({ id, createdAt, authorFullName, type: 'STOCK_AUDIT', productName: id });
  let dashboardNow = '2026-11-03T03:00:00Z';
  class ClockDate extends Date { constructor(...args) { super(...(args.length ? args : [dashboardNow])); } }
  const empty = () => ({});
  const imports = {
    react: { useState(initial) { const index = cursor++; if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial; return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; }, useEffect: fn => effects.push(fn), useMemo: fn => fn() },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    '../utils/dashboardDateRange': helper('dashboardDateRange.js'),
    '../utils/dashboardActivity': helper('dashboardActivity.js'),
    '../utils/reportData': helper('reportData.js'),
    '../api/api': {
      auditPostAPI: { getAll: async () => ({ data: [dated('yesterday', '2026-11-02T10:00:00', 'Dara'), dated('sunday', '2026-11-01T10:00:00', 'Sok'), dated('last-month', '2026-10-30T10:00:00', 'Rithy')] }) },
      stockAPI: { getMovements: async () => ({ data: { content: [{ id: 'today', createdAt: '2026-11-02T17:15:00Z', type: 'RECEIVE', qty: 3, userId: 'Chenda' }], last: true } }) },
    },
    '../data/systemFeatures': { AUDIT_FEED_ENABLED: false },
    '../components/DashboardStockOverview': { default: 'StockOverview' },
    '../components/ProductPicture': { default: 'ProductPicture' },
    '../hooks/useLocationStock': { useLocationStock: () => ({ stockRows: [], catalog: [], stockLoading: false, stockError: '', refreshStock() {} }) },
    '../utils/stockReport': { buildStockReport: () => [] },
    '../utils/dashboardStock': { buildShelfAlerts: () => [] },
    '../utils/productMeta': { enrichProductList: rows => rows },
    '../components/ui': { PageHeader: 'PageHeader', StatCard: 'StatCard', StatGrid: 'StatGrid' },
    '../mapping/store': { useStore: () => ({ db: { blocks: [], locations: [], products: [] } }) },
    '../mapping/auth': { useAuth: () => ({ user: { role: 'ADMIN' } }) },
    '../mapping/roles': { useRoles: () => ({ isRoleAdmin: () => true, canModifyFeature: () => true }) },
    '../mapping/i18n': { useLang: () => ({ lang: 'en', t: key => key, pick: value => value?.en || value }) },
    '../utils/planogramData': { CATEGORY_METADATA: {}, parseLocationCode: () => null },
    '../services/auditService': { ...metrics.exports, getAuditPosts: () => [], getUnreadAuditInfo: () => ({ count: 0, unreadIds: new Set(), unreadPosts: [] }) },
    './Dashboard.css': {},
  };
  const mod = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/pages/DashboardPage.jsx'), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'cjs' }).code, {
    module: mod, exports: mod.exports, Date: ClockDate, setInterval: () => 1, clearInterval() {},
    window: { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener() {} },
    require: id => { if (!(id in imports)) throw Error(id); return imports[id]; },
  });
  const flatten = node => Array.isArray(node) ? node.flatMap(flatten) : node && typeof node === 'object' ? [node, ...flatten(node.props?.children), ...flatten(node.props?.actions)] : [node];
  function render() { cursor = 0; return flatten(mod.exports.default({})); }
  render(); effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  const nodes = render();
  assert.equal(nodes.some(node => node?.props?.label === 'Dashboard activity period'), false);
  assert.equal(nodes.some(node => node?.props?.['aria-label'] === 'Selected activity period results'), false);
  const status = nodes.find(node => node?.props?.role === 'status');
  assert.match(flatten(status).filter(node => typeof node === 'string').join(''), /Today · 1 activity/);
  const text = nodes.filter(node => typeof node === 'string').join(' ');
  assert.match(text, /Chenda/);
  assert.doesNotMatch(text, /Activity for selected period|Dara|Rithy|Sok/);
  assert.ok(listeners.has('stock_locations_updated'));
  assert.ok(listeners.has('focus'));
});
