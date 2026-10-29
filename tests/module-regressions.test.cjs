const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

// Exercise component actions without a server or changes to real store data.
function harness(file, imports = {}, stored = {}, browser = {}, development = true, offlineLogin = false) {
  const storage = new Map(Object.entries(stored));
  const states = [];
  const effects = [];
  let cursor = 0;
  const jsx = (type, props) => ({ type, props: props || {} });
  const react = {
    createContext: () => ({ Provider: 'Provider' }),
    useContext: () => null,
    useEffect: (fn) => { effects.push(fn); },
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: () => ({ current: null }),
    useState: (initial) => {
      const index = cursor++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], (value) => {
        states[index] = typeof value === 'function' ? value(states[index]) : value;
      }];
    },
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const compiled = transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic', define: {
    'import.meta.env.DEV': String(development),
    'import.meta.env.VITE_ALLOW_OFFLINE_LOGIN': JSON.stringify(String(offlineLogin)),
  } }).code;
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  vm.runInNewContext(compiled, {
    module, exports: module.exports, console, localStorage, window: browser,
    require: (name) => {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name in imports) return imports[name];
      if (name === '../utils/accountSession') {
        const sessionModule = { exports: {} };
        const code = transformSync(fs.readFileSync(path.join(__dirname, '../src/utils/accountSession.js'), 'utf8'), { format: 'cjs' }).code;
        vm.runInNewContext(code, { module: sessionModule, exports: sessionModule.exports, localStorage });
        return sessionModule.exports;
      }
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return {
    storage,
    effects,
    render(name = 'default') { cursor = 0; effects.length = 0; return module.exports[name]({ children: null }); },
  };
}

const session = { id: 7, username: 'operator', fullName: 'Operator', role: 'IT_DEV', active: true };
function authHarness(token, api, users = []) {
  return harness('mapping/auth.jsx', { './api': { api, getToken: () => token, setToken: () => {} } }, {
    store_mapping_user: JSON.stringify(session),
    store_mapping_local_users: JSON.stringify(users),
  }, {}, true, token === 'offline-demo-token');
}

test('online user operations surface server failures without changing a local directory', async () => {
  const api = Object.fromEntries(['getUsers', 'createUser', 'resetPassword', 'updateUser', 'deleteUser']
    .map((name) => [name, async () => { throw new Error('Server rejected operation'); }]));
  const h = authHarness('real-token', api, [session]);
  const auth = h.render('AuthProvider').props.value;
  const before = h.storage.get('store_mapping_local_users');
  for (const operation of [
    () => auth.getUsers(),
    () => auth.createUser({ username: 'new', fullName: 'New User', password: 'temp123', role: 'SHELF_STAFF' }),
    () => auth.resetUserPassword(7, 'temp123'),
    () => auth.updateUser(7, { fullName: 'Changed' }),
    () => auth.deleteUser(7),
  ]) await assert.rejects(operation, /Server rejected operation/);
  assert.equal(h.storage.get('store_mapping_local_users'), before);
});

test('successful edits and resets of the signed-in user refresh the session', async () => {
  const updated = { ...session, fullName: 'Updated Operator', sessionTimeoutMinutes: 10 };
  const h = authHarness('real-token', {
    updateUser: async () => updated,
    resetPassword: async () => ({ ...updated, mustChangePassword: true }),
  });
  const auth = h.render('AuthProvider').props.value;
  await auth.updateUser(7, { fullName: updated.fullName });
  assert.equal(JSON.parse(h.storage.get('store_mapping_user')).fullName, updated.fullName);
  assert.equal(JSON.parse(h.storage.get('store_mapping_user')).sessionTimeoutMinutes, 10);
  await auth.resetUserPassword(7, 'temp123');
  assert.equal(JSON.parse(h.storage.get('store_mapping_user')).mustChangePassword, true);
});

test('timeout events clear the live auth state and show an expired-session message', () => {
  const listeners = new Map();
  const h = harness('mapping/auth.jsx', { './api': { api: {}, getToken: () => 'real-token', setToken() {} } }, {
    store_mapping_user: JSON.stringify(session), store_mapping_token: 'real-token',
    store_mapping_session_activity: '{}', token: 'legacy', user: 'legacy',
  }, { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) });
  assert.equal(h.render('AuthProvider').props.value.isAuthenticated, true);
  const cleanup = h.effects[0]();
  listeners.get('session_timeout')();
  const auth = h.render('AuthProvider').props.value;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.sessionExpired, true);
  for (const key of ['store_mapping_user', 'store_mapping_session_activity', 'token', 'user']) assert.equal(h.storage.has(key), false);
  cleanup(); assert.equal(listeners.size, 0);
});

test('offline account changes persist, and deleted demo users stay deleted', async () => {
  const h = authHarness('offline-demo-token', {}, [
    { ...session, password: 'temp123' },
    { id: 2, username: 'staff', fullName: 'Staff', role: 'SHELF_STAFF', password: 'staff123' },
  ]);
  const auth = h.render('AuthProvider').props.value;
  await auth.deleteUser(2);
  assert.equal((await auth.getUsers()).some((u) => u.username === 'staff'), false);
  await auth.createUser({ username: 'new', fullName: 'New User', password: 'temp123', role: 'SHELF_STAFF', sessionTimeoutMinutes: 1 });
  assert.equal((await auth.getUsers()).find((u) => u.username === 'new').mustChangePassword, true);
  assert.equal((await auth.getUsers()).find((u) => u.username === 'new').sessionTimeoutMinutes, 1);
  await assert.rejects(() => auth.createUser({ username: 'new', fullName: 'New User', password: 'temp123', role: 'SHELF_STAFF' }), /already exists/);
});

test('production login never falls back to demo credentials when the backend is unavailable', async () => {
  const h = harness('mapping/auth.jsx', { './api': {
    api: { login: async () => { throw new Error('Failed to fetch'); } },
    getToken: () => null, setToken: () => {},
  } }, {}, {}, false);
  const result = await h.render('AuthProvider').props.value.login('admin', 'admin123');
  assert.equal(result.success, false);
  assert.equal(h.render('AuthProvider').props.value.isAuthenticated, false);
  assert.equal(h.storage.has('store_mapping_local_users'), false);
});

test('shared development login does not silently create an offline session on network failure', async () => {
  const h = harness('mapping/auth.jsx', { './api': {
    api: { login: async () => { throw new Error('Failed to fetch'); } },
    getToken: () => null, setToken: () => {},
  } });
  const result = await h.render('AuthProvider').props.value.login('admin', 'admin123');
  assert.equal(result.success, false);
  assert.equal(h.render('AuthProvider').props.value.isAuthenticated, false);
  assert.equal(h.storage.has('store_mapping_local_users'), false);
});

test('mapping refresh reuses included locations and saves cache after state updates', async () => {
  const empty = () => ({ zones: [], tables: [], floors: [], blocks: [], mappings: [], products: [], locationCodes: [] });
  const initial = empty();
  let locationRequests = 0;
  const h = harness('mapping/store.jsx', {
    './api': { api: {
      getState: async () => initial,
      getLocationCodes: async () => { locationRequests++; return []; },
      saveProduct: async (product) => ({ ...product, id: 'real-1' }),
    } },
    './db': { emptyDB: empty, seedDB: empty },
    '../utils/locationArea': { locationArea: item => item?.area || 'STORE' },
    '../utils/planogramData': { toLocationArray: (value) => Array.isArray(value) ? value : value ? String(value).split(',').map((v) => v.trim()) : [] },
  }, { bg_all_data_purged_flag_v3: 'true', 'store-mapping-db-v2': JSON.stringify(initial) });
  let store = h.render('StoreProvider').props.value;
  await store.refreshFromBackend();
  assert.equal(locationRequests, 0);
  store = h.render('StoreProvider').props.value;
  const before = h.storage.get('store-mapping-db-v2');
  const result = await store.saveProductEntity({ sku: 'SKU-12345', nameEn: 'Fresh Fruit Box' });
  assert.equal(result.success, true);
  assert.equal(h.storage.get('store-mapping-db-v2'), before, 'state updater must not synchronously serialize the entire database');
  store = h.render('StoreProvider').props.value;
  assert.equal(store.db.products[0].nameEn, 'Fresh Fruit Box');
  h.effects[2](); // Central cache persistence effect, after React commits the state.
  assert.equal(JSON.parse(h.storage.get('store-mapping-db-v2')).products.length, 1);
  assert.equal(h.storage.get('store-mapping-db-v2'), h.storage.get('store_mapping_db'));
});

function nodes(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap((child) => nodes(child, predicate));
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props?.children, predicate)];
}
function textOf(tree) {
  if (Array.isArray(tree)) return tree.map(textOf).join('');
  if (tree && typeof tree === 'object') return textOf(tree.props?.children);
  return tree == null || typeof tree === 'boolean' ? '' : String(tree);
}

test('QR label rendering, selection, and paginated print output agree', () => {
  let printed = '';
  const blocks = Array.from({ length: 25 }, (_, i) => ({ id: `slot-${i}`, code: `SHELF-${i}`, area: 'STORE' }));
  const db = { blocks, products: [], mappings: [], floors: [], tables: [], zones: [] };
  const h = harness('pages/QrLabelsPage.jsx', {
    'qrcode.react': { QRCodeSVG: 'QRCode' },
    '../components/AdvanceFilterBar': { default: 'FilterBar' },
    '../components/ui': Object.fromEntries(['EmptyState', 'PageHeader', 'StatCard', 'StatGrid'].map((name) => [name, name])),
    '../mapping/db': { blocksOfArea: (_, area) => blocks.filter((b) => b.area === area), blockCode: (_, b) => b.code, blockArea: (_, b) => b.area },
    '../mapping/i18n': { useLang: () => ({ t: (key) => key, pick: (value) => value }) },
    '../mapping/store': { useStore: () => ({ db }) },
    '../mapping/roles': { useRoles: () => ({ isRoleAdmin: () => true, canModifyModule: () => true }) },
    '../mapping/auth': { useAuth: () => ({ user: session }) },
    '../utils/barcodeGenerator': { Barcode: 'Barcode' },
    '../utils/planogramData': { extractPlanogramFacets: () => ({}), parseLocationCode: () => ({ isValid: true, round: 'AW2', side: 'L', block: '01', cell: '02' }) },
  }, {}, { open: () => ({ document: { write: (html) => { printed = html; }, close: () => {} } }) });

  const button = (tree, label) => nodes(tree, (n) => n.type === 'button' && textOf(n).includes(label))[0];
  const cards = () => blocks.map((b) => ({
    dataset: { labelId: b.id },
    cloneNode: () => ({ querySelectorAll: () => [], style: {}, outerHTML: `<div data-label-id="${b.id}">Label ${b.id}</div>` }),
  }));
  const print = (tree) => {
    nodes(tree, (n) => n.props.ref)[0].props.ref.current = { children: cards() };
    const header = nodes(tree, (n) => n.type === 'PageHeader')[0];
    nodes(header.props.actions, (n) => n.type === 'button')[0].props.onClick();
  };
  let tree = h.render();
  assert.equal(nodes(tree, (n) => n.props['data-label-id']).length, 25);
  assert.match(textOf(tree), /AW2 Face L/);
  print(tree);
  assert.equal((printed.match(/<section class="labels-print-page">/g) || []).length, 2);

  nodes(tree, (n) => n.type === 'input' && n.props.title === 'Toggle include in print')[0].props.onChange();
  tree = h.render();
  print(tree);
  assert.doesNotMatch(printed, /data-label-id="slot-0"/);
  assert.equal((printed.match(/data-label-id=/g) || []).length, 24);
  assert.equal((printed.match(/<section class="labels-print-page">/g) || []).length, 1);

  button(tree, 'Thermal').props.onClick();
  print(h.render());
  assert.match(printed, /size: 80mm 50mm/);
  assert.match(printed, /height: 46mm/);
  assert.equal((printed.match(/<section class="labels-print-page">/g) || []).length, 24);

  button(h.render(), 'Select All Filtered').props.onClick();
  button(h.render(), 'Deselect All').props.onClick();
  tree = h.render();
  const header = nodes(tree, (n) => n.type === 'PageHeader')[0];
  assert.equal(nodes(header.props.actions, (n) => n.type === 'button')[0].props.disabled, true);
});
