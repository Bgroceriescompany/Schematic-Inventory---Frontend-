const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { bundle } = require('./helpers/locations-runtime.cjs');

const fixture = {
  zones: ['A', 'B'].map(id => ({ id, area: 'STORE', code: id, number: id === 'A' ? 1 : 2, nameEn: id })),
  tables: ['A', 'B'].map(id => ({ id, zoneId: id, number: 1 })),
  floors: ['A', 'B'].map(id => ({ id, tableId: id, number: 1 })),
  blocks: Array.from({ length: 45 }, (_, i) => ({ id: `b${i}`, floorId: i < 25 ? 'A' : 'B', number: i + 1, code: `QA-SLOT-${i}`, productId: null })),
  products: [], mappings: [], locationCodes: [],
};

async function render({ page = 1, category = 'ALL', view = 'tree', area = 'STORE' } = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src/pages/LocationsPage.jsx'), 'utf8')
    .replace('const [tablePage, setTablePage] = useState(1)', `const [tablePage, setTablePage] = useState(${page})`)
    .replace("category: 'ALL'", `category: '${category}'`)
    .replace("useState('tree')", `useState('${view}')`)
    .replace("['STORE', 'STOCK_ROOM', 'WAREHOUSE'].find(a => canArea(a, 'view')) || 'STORE'", `'${area}'`);
  const module = { exports: {} };
  vm.runInNewContext(await bundle(false, source, { ...fixture, zones: fixture.zones.map(zone => ({ ...zone, area })) }), { module, exports: module.exports, require, console,
    localStorage: { getItem: () => null }, navigator: { userAgent: 'runtime-test' } });
  return renderToStaticMarkup(React.createElement(module.exports.Runtime));
}

test('Store tree shows only 20 locations and subsequent pages contain the remaining locations', async () => {
  const first = await render();
  assert.equal((first.match(/aria-label="Location pagination"/g) || []).length, 2);
  assert.equal((first.match(/class="block-tile"/g) || []).length, 20);
  assert.match(first, /QA-SLOT-19/);
  assert.doesNotMatch(first, /QA-SLOT-20/);
  assert.match(first, /Page 1 \/ 3/);
  const second = await render({ page: 2 });
  assert.equal((second.match(/class="block-tile"/g) || []).length, 20);
  assert.match(second, /QA-SLOT-20/);
  assert.match(second, /QA-SLOT-39/);
  assert.doesNotMatch(second, /QA-SLOT-40/);
  const last = await render({ page: 3 });
  assert.equal((last.match(/class="block-tile"/g) || []).length, 5);
  assert.match(last, /QA-SLOT-44/);
});

test('category filtering covers all locations before paging and clamps an out-of-range page', async () => {
  const html = await render({ page: 3, category: 'B' });
  assert.equal((html.match(/class="block-tile"/g) || []).length, 20);
  assert.match(html, /QA-SLOT-25/);
  assert.match(html, /QA-SLOT-44/);
  assert.doesNotMatch(html, /QA-SLOT-24/);
  assert.match(html, /Page 1 \/ 1/);
});

test('Store table also uses 20 entries per page', async () => {
  const html = await render({ view: 'table' });
  assert.match(html, /QA-SLOT-19/);
  assert.doesNotMatch(html, /QA-SLOT-20/);
  assert.match(html, /Page 1 \/ 3/);
});

for (const area of ['STOCK_ROOM', 'WAREHOUSE']) {
  test(area + ' tree and table paginate in groups of 20', async () => {
    for (const view of ['tree', 'table']) {
      const html = await render({ area, view, page: 2 });
      assert.equal((html.match(/aria-label="Location pagination"/g) || []).length, 2);
      assert.match(html, /QA-SLOT-20/);
      assert.match(html, /QA-SLOT-39/);
      assert.doesNotMatch(html, /QA-SLOT-40/);
      assert.match(html, /Page 2 \/ 3/);
      if (view === 'tree') assert.equal((html.match(/class="block-tile"/g) || []).length, 20);
    }
  });
}
