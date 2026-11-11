const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync, transformSync } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function utility(file) {
  const mod = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils', file)], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: mod, exports: mod.exports });
  return mod.exports;
}

test('audit refill report loads saved audits and historical transfers and applies every date preset', async () => {
  const dates = utility('reportDateRange.js');
  const operations = utility('reportData.js');
  const merge = utility('auditReportData.js');
  const states = [], effects = [], calls = [];
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const mod = { exports: {} };
  const now = new Date('2026-11-03T03:00:00Z');
  const history = [{ id: 'local-refill', timestamp: '2026-11-03T00:15:00+07:00', productName: 'Today refill', productSku: 'R1', quantity: 3 }];
  const imports = {
    react: { useState(initial) { const index = cursor++; if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial; return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; }, useMemo: fn => fn(), useCallback: fn => fn, useEffect: fn => effects.push(fn) },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-router-dom': { useNavigate: () => () => {} }, xlsx: {},
    '../../context/LanguageContext': { useLanguage: () => ({ lang: 'en' }) },
    '../../context/ThemeContext': { useTheme: () => ({ isDark: false }) },
    '../../services/auditService': { getAuditPosts: () => [] },
    '../../utils/reportData': operations,
    '../../utils/reportDateRange': { ...dates, matchesReportDate: (value, preset, start, end) => dates.matchesReportDate(value, preset, start, end, now) },
    '../../utils/auditReportData': merge,
    './RefillAuditReport.css': {},
    '../../api/api': {
      auditPostAPI: { getAll: async () => ({ data: [
        { id: 'AUD-8901', type: 'STOCK_AUDIT', createdAt: '2026-10-17T10:00:00', productName: 'Older stock audit', productSku: 'A1' },
        { id: 'audit-yesterday', type: 'STOCK_AUDIT', createdAt: '2026-11-02T10:00:00', productName: 'Yesterday audit', productSku: 'A2' },
      ] }) },
      stockAPI: { getMovements: async params => { calls.push(params); return { data: { content: [
        { id: 'movement-old', type: 'TRANSFER', createdAt: '2026-10-30T12:00:00', productName: 'Historical transfer', productSku: 'T1', qty: 4, fromLocationCode: 'WH-01', toLocationCode: 'S1', toLocationArea: 'STORE' },
        { id: 'movement-receipt', type: 'RECEIVE', createdAt: '2026-11-03T09:00:00', productName: 'Today receipt', productSku: 'RC1', qty: 2, toLocationCode: 'RECEIVING-STAGE', toLocationArea: 'RECEIVING' },
      ], last: true } }; } },
      activityLogAPI: { getAll: async () => ({ data: [] }) },
    },
  };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(__dirname, '../src/pages/Stock/RefillAuditReport.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module: mod, exports: mod.exports, console,
    localStorage: { getItem: key => key === 'bgs_add_product_refill_history' ? JSON.stringify(history) : null },
    window: { addEventListener() {}, removeEventListener() {} },
    require: id => { if (!(id in imports)) throw Error(id); return imports[id]; },
  });
  function render() { cursor = 0; return mod.exports.default(); }
  const flatten = node => Array.isArray(node) ? node.flatMap(flatten) : node && typeof node === 'object' ? [node, ...flatten(node.props?.children)] : [node];
  render();
  effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(states[0].length, 5);
  assert.equal(calls[0].page, 0);
  function choose(label) {
    const nodes = flatten(render());
    nodes.find(node => node?.type === 'button' && node.props.children === label).props.onClick();
    return flatten(render()).filter(node => typeof node === 'string').join(' ');
  }
  let text = choose('Yesterday');
  assert.match(text, /Yesterday audit/);
  assert.doesNotMatch(text, /Today refill|Older stock audit|Historical transfer/);
  text = choose('Last 7 Days');
  assert.match(text, /Historical transfer/);
  assert.match(text, /Yesterday audit/);
  assert.match(text, /Today refill/);
  assert.match(text, /Today receipt/);
  assert.doesNotMatch(text, /Older stock audit/);
  text = choose('Last 30 Days');
  assert.match(text, /Older stock audit/);
  assert.match(text, /Historical transfer/);
  // Page through a larger filtered result set without losing or duplicating rows.
  const template = states[0][0];
  states[0] = Array.from({ length: 31 }, (_, index) => ({ ...template, id: `page-${index}`, productName: `Paged product ${index}`, timestamp: '2026-11-03T09:00:00+07:00' }));
  const pageRows = () => flatten(render()).filter(node => node?.type === 'tr' && node.props.className?.includes('rar-table-row'));
  const button = label => flatten(render()).find(node => node?.type === 'button' && node.props.children === label);
  assert.equal(pageRows().length, 15);
  const rowText = () => flatten(pageRows()).filter(node => typeof node === 'string').join(' ');
  assert.match(rowText(), /Paged product 0\b/);
  assert.doesNotMatch(rowText(), /Paged product 15\b/);
  assert.equal(button('Previous').props.disabled, true);
  button('Next').props.onClick();
  assert.equal(pageRows().length, 15);
  assert.match(rowText(), /Paged product 15\b/);
  assert.doesNotMatch(rowText(), /Paged product 0\b/);
  assert.match(flatten(render()).filter(node => typeof node === 'string').join(' '), /Showing 16–30 of 31 records/);
  button('Next').props.onClick();
  assert.equal(pageRows().length, 1);
  assert.match(rowText(), /Paged product 30\b/);
  assert.equal(button('Next').props.disabled, true);
  assert.match(flatten(render()).filter(node => typeof node === 'string').join(' '), /Showing 31–31 of 31 records/);
  button('Previous').props.onClick();
  assert.equal(pageRows().length, 15);
  // A refreshed smaller result clamps the page instead of displaying a blank table.
  states[0] = states[0].slice(0, 2);
  assert.equal(pageRows().length, 2);
  assert.equal(button('Previous').props.disabled, true);
  assert.equal(button('Next').props.disabled, true);
});
