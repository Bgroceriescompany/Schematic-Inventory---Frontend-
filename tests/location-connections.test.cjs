const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync, transformSync } = require('esbuild');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function loadResolver() {
  const module = { exports: {} };
  vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils/locationConnections.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module, exports: module.exports });
  return module.exports.resolveLocationConnections;
}
const resolve = loadResolver();
const values = nodes => Array.from(nodes, node => node.code);
const chain = () => ({
  blocks: [], mappings: [],
  locationCodes: [
    { id: 'main', code: 'BG01-MAIN', area: 'STORE', linkedStockRoom: 'R1-G3-S2' },
    { id: 'room', code: 'R1-G3-S2', area: 'STOCK_ROOM', linkedStoreLocation: 'BG01-MAIN', linkedStockRoom: 'R1-G3-S2', linkedWarehouse: 'TEST1-TEST2' },
    { id: 'warehouse', code: 'TEST1-TEST2', area: 'WAREHOUSE', linkedStockRoom: 'R1-G3-S2' },
  ],
});

test('Main Store shows linked Stock Room and the exact Warehouse route through it', () => {
  const info = resolve('BG01-MAIN', null, chain());
  assert.equal(info.area, 'STORE');
  assert.deepEqual(values(info.stockRooms), ['R1-G3-S2']);
  assert.deepEqual(values(info.upstreamWarehouses), ['TEST1-TEST2']);
  assert.deepEqual(values(info.paths[0].warehouses), ['TEST1-TEST2']);
  assert.equal(info.paths[0].stockRoom.code, 'R1-G3-S2');
});

test('Stock Room shows both types and never labels a Warehouse as Main Store', () => {
  const info = resolve('R1-G3-S2', null, chain());
  assert.deepEqual(values(info.mainStores), ['BG01-MAIN']);
  assert.deepEqual(values(info.warehouses), ['TEST1-TEST2']);
  assert.deepEqual(values(info.stockRooms), []); // Backend self-code aliases are not links.
  const warehouse = resolve('TEST1-TEST2', null, chain());
  assert.equal(warehouse.area, 'WAREHOUSE');
  assert.deepEqual(values(warehouse.stockRooms), ['R1-G3-S2']);
  assert.deepEqual(values(warehouse.downstreamStores), ['BG01-MAIN']);
});

test('one-sided saved links are resolved in reverse without cross-area guesses', () => {
  const db = chain();
  db.locationCodes[0].linkedStockRoom = '';
  db.locationCodes[1].linkedWarehouse = '';
  assert.deepEqual(values(resolve('BG01-MAIN', null, db).upstreamWarehouses), ['TEST1-TEST2']);
  assert.deepEqual(values(resolve('R1-G3-S2', null, db).warehouses), ['TEST1-TEST2']);
  db.locationCodes[1].linkedStoreLocation = 'TEST1-TEST2'; // Incorrect historical alias.
  assert.deepEqual(values(resolve('R1-G3-S2', null, db).mainStores), []);
});

test('fresh API data overrides stale block links and obsolete mapping rows', () => {
  const db = chain();
  db.blocks = [
    { id: 'main-block', code: 'BG01-MAIN', area: 'STORE', linkedStockRoom: 'R1-G3-S2' },
    { id: 'room-block', code: 'R1-G3-S2', area: 'STOCK_ROOM', linkedStoreLocation: 'BG01-MAIN', linkedWarehouse: 'TEST1-TEST2' },
  ];
  db.mappings = [{ storeBlockId: 'main-block', stockBlockId: 'room-block' }];
  const fresh = db.locationCodes.map(item => ({ ...item, linkedStockRoom: '', linkedStoreLocation: '', linkedWarehouse: '' }));
  const info = resolve('BG01-MAIN', db.blocks[0], db, fresh);
  assert.equal(info.isLinked, false);
  assert.equal(info.mappings.length, 0);
  assert.deepEqual(values(resolve('R1-G3-S2', db.blocks[1], db, fresh).warehouses), []);
});

test('legacy block-only mappings remain supported and preserve explicit Warehouse area', () => {
  const db = {
    zones: [{ id: 'store-zone', area: 'STORE' }, { id: 'room-zone', area: 'STOCK_ROOM' }],
    tables: [{ id: 'st', zoneId: 'store-zone' }, { id: 'rt', zoneId: 'room-zone' }],
    floors: [{ id: 'sf', tableId: 'st' }, { id: 'rf', tableId: 'rt' }],
    blocks: [{ id: 'm', code: 'BG01-MAIN', floorId: 'sf' }, { id: 'r', code: 'CUSTOM-ROOM', floorId: 'rf' }],
    mappings: [{ storeBlockId: 'm', stockBlockId: 'r' }], locationCodes: [],
  };
  assert.deepEqual(values(resolve('BG01-MAIN', db.blocks[0], db).stockRooms), ['CUSTOM-ROOM']);
  assert.deepEqual(values(resolve('CUSTOM-ROOM', db.blocks[1], db).mainStores), ['BG01-MAIN']);
});

test('multiple Stock Rooms keep their Warehouse paths separate and missing codes stay unavailable', () => {
  const db = chain();
  db.locationCodes.push({ code: 'ROOM-2', area: 'STOCK_ROOM', linkedStoreLocation: 'BG01-MAIN', linkedWarehouse: 'WH-MISSING' });
  const info = resolve('BG01-MAIN', null, db);
  assert.equal(info.paths.length, 2);
  const second = info.paths.find(path => path.stockRoom.code === 'ROOM-2');
  assert.deepEqual(values(second.warehouses), ['WH-MISSING']);
  assert.equal(second.warehouses[0].available, false);
  assert.deepEqual(values(info.paths.find(path => path.stockRoom.code === 'R1-G3-S2').warehouses), ['TEST1-TEST2']);
});

test('different store prefixes and unrelated fallback blocks cannot claim another location', () => {
  const db = chain();
  db.locationCodes.push({ code: 'BG02-MAIN', area: 'STORE' });
  assert.equal(resolve('BG02-MAIN', null, db).isLinked, false);
  const info = resolve('UNKNOWN-CODE', { id: 'unrelated', code: 'R1-G3-S2', area: 'STOCK_ROOM' }, db);
  assert.equal(info.targetCode, 'UNKNOWN-CODE');
  assert.equal(info.area, 'STORE');
  assert.equal(info.isLinked, false);
});

function loadPanel() {
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props: props || {} });
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(__dirname, '../src/components/LocationConnections.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports,
    require: name => {
      if (name === 'react') return { useState: initial => [initial, () => {}] };
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === '../mapping/i18n') return { useLang: () => ({ lang: 'en' }) };
      throw Error(name);
    },
  });
  return module.exports.default;
}
function nodes(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(child => nodes(child, predicate));
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props?.children, predicate)];
}
test('both detail panels expose separate Main Store and Warehouse options with correct navigation codes', () => {
  const Panel = loadPanel();
  const clicked = [];
  const tree = Panel({ info: resolve('R1-G3-S2', null, chain()), onOpenLocation: code => clicked.push(code) });
  assert.deepEqual(nodes(tree, node => node.type === 'section').map(node => node.props['aria-label']), ['Linked Main Store Locations', 'Linked Warehouse Locations']);
  const buttons = nodes(tree, node => node.type === 'button' && node.props['aria-label']?.startsWith('View '));
  assert.deepEqual(buttons.map(button => button.props['aria-label']), ['View Main Store location BG01-MAIN', 'View Warehouse location TEST1-TEST2']);
  buttons.forEach(button => button.props.onClick());
  assert.deepEqual(clicked, ['BG01-MAIN', 'TEST1-TEST2']);
});
