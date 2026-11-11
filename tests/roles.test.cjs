const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

function harness(saved, failSave = false) {
  let state;
  let value = saved;
  function load(file, dependencies) {
    const module = { exports: {} };
    const code = transformSync(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
    vm.runInNewContext(code, { module, exports: module.exports, require: (id) => dependencies[id],
      localStorage: { getItem: () => value, setItem: (_, next) => { if (failSave) throw Error('Storage full'); value = next; } },
      window: { dispatchEvent() {} }, CustomEvent: function () {} });
    return module.exports;
  }
  const access = load('utils/stockLocationAccess.js', {});
  const data = load('data/rolePrivilegesData.js', { '../utils/stockLocationAccess': access });
  const roles = load('mapping/roles.jsx', {
    react: { createContext: () => ({ Provider: 'provider' }), useEffect() {}, useState: (initial) => {
      if (!state) state = initial();
      return [state, (next) => { state = next; }];
    } },
    'react/jsx-runtime': { jsx: (_, props) => props }, './i18n': {}, '../data/rolePrivilegesData': data, '../utils/stockLocationAccess': access,
  });
  return { api: () => roles.RolesProvider({}).value, saved: () => value, defaults: roles.DEFAULT_ROLES };
}

test('QR Label area permissions remain independent after saving and reloading', () => {
  const h = harness();
  const role = h.api().roles.find(r => r.id === 'STOCK_CONTROLLER');
  const permissions = JSON.parse(JSON.stringify(role.permissions));
  permissions.modules.labels = 'MODIFY';
  permissions.features.labels_area_store = 'MODIFY';
  permissions.features.labels_area_stock_room = 'READ';
  permissions.features.labels_area_warehouse = 'NO_ACCESS';
  assert.equal(h.api().updateRole(role.id, { permissions }).success, true);
  const reloaded = harness(h.saved()).api();
  assert.equal(reloaded.getRolePermission(role.id, 'labels', 'labels_area_store'), 'MODIFY');
  assert.equal(reloaded.getRolePermission(role.id, 'labels', 'labels_area_stock_room'), 'READ');
  assert.equal(reloaded.getRolePermission(role.id, 'labels', 'labels_area_warehouse'), 'NO_ACCESS');
});

test('legacy global label grants migrate without overwriting explicit area restrictions', () => {
  const seed = JSON.parse(JSON.stringify(harness().defaults));
  const role = seed.find(r => r.id === 'STOCK_CONTROLLER');
  delete role.permissions.features.labels_area_store;
  delete role.permissions.features.labels_area_stock_room;
  role.permissions.features.labels_area_warehouse = 'NO_ACCESS';
  role.permissions.features.labels_print = 'MODIFY';
  const h = harness(JSON.stringify(seed));
  assert.equal(h.api().getRolePermission(role.id, 'labels', 'labels_area_store'), 'MODIFY');
  assert.equal(h.api().getRolePermission(role.id, 'labels', 'labels_area_stock_room'), 'MODIFY');
  assert.equal(h.api().getRolePermission(role.id, 'labels', 'labels_area_warehouse'), 'NO_ACCESS');
});

test('deleted optional default roles stay deleted after reload', () => {
  const h = harness();
  assert.equal(h.api().deleteRole('DESIGNER').success, true);
  assert.equal(harness(h.saved()).api().roles.some((r) => r.id === 'DESIGNER'), false);
});
test('reject blank names, duplicate names and invalid role codes', () => {
  const h = harness();
  assert.equal(h.api().updateRole('DESIGNER', { name: '   ' }).success, false);
  assert.equal(h.api().createRole({ name: ' store manager ', id: 'NEW' }).success, false);
  assert.equal(h.api().createRole({ name: 'New role', id: '___' }).success, false);
});
test('assigned roles cannot be deleted with differing case or whitespace', () => {
  assert.equal(harness().api().deleteRole('DESIGNER', [{ role: ' designer ' }]).success, false);
});
test('last administrator cannot be demoted or deleted', () => {
  const seed = harness().defaults.map((r) => ({ ...r, isAdmin: r.id === 'IT_DEV' }));
  const h = harness(JSON.stringify(seed));
  assert.equal(h.api().updateRole('IT_DEV', { isAdmin: false }).success, false);
  assert.equal(h.api().deleteRole('IT_DEV').success, false);
});
test('storage failures do not change in-memory role state', () => {
  const initial = JSON.stringify(harness().defaults);
  const h = harness(initial, true);
  assert.equal(h.api().updateRole('DESIGNER', { name: 'Changed' }).success, false);
  assert.equal(h.api().roles.find((r) => r.id === 'DESIGNER').name, 'Designer');
  assert.equal(h.api().createRole({ name: 'New role' }).success, false);
  assert.equal(h.api().deleteRole('DESIGNER').success, false);
  assert.equal(h.saved(), initial);
});
test('malformed stored role data recovers without crashing', () => {
  for (const value of ['null', '{}', '[null]', 'not json']) assert.equal(harness(value).api().roles.length, harness().defaults.length);
});

test('warehouse role grants only warehouse code actions and no cross-area links', () => {
  const api = harness().api();
  assert.equal(api.canAccessModule('WAREHOUSE_STAFF', 'stock'), false);
  for (const area of ['store_locations', 'stockroom_locations', 'location', 'mapping', 'users']) {
    assert.equal(api.canAccessModule('WAREHOUSE_STAFF', area), false, area);
  }
  for (const action of ['view', 'create', 'edit', 'delete']) assert.equal(api.canModifyFeature('WAREHOUSE_STAFF', `warehouse_locations_${action}`, 'warehouse_locations'), true);
  assert.equal(api.canModifyFeature('WAREHOUSE_STAFF', 'warehouse_locations_link', 'warehouse_locations'), false);
  assert.equal(api.canAccessModule('STOCK_CONTROLLER', 'warehouse_locations'), false);
  assert.equal(api.canAccessModule('SHELF_STAFF', 'warehouse_locations'), false);
});

test('old stock permissions never implicitly grant warehouse access', () => {
  const h = harness();
  const api = h.api();
  const old = { id: 'OLD_STOCK', name: 'Old Stock', permissions: { modules: { stock: 'MODIFY' }, features: {} } };
  assert.equal(api.getRolePermission(old, 'warehouse_locations', 'warehouse_locations_edit'), 'NO_ACCESS');
});

function modalHarness() {
  const provider = harness();
  const states = [];
  let cursor = 0;
  let confirmed = false;
  const react = { useState(initial) { const i = cursor++; if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial; return [states[i], (v) => { states[i] = typeof v === 'function' ? v(states[i]) : v; }]; }, useMemo: (fn) => fn(),
    useRef(initial) { const i = cursor++; if (!(i in states)) states[i] = { current: initial }; return states[i]; } };
  const compile = (file, imports) => {
    const module = { exports: {} };
    vm.runInNewContext(transformSync(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
      module, exports: module.exports, require: (id) => imports[id], window: { confirm: () => { confirmed = true; return false; } },
    });
    return module.exports;
  };
  const access = compile('utils/stockLocationAccess.js', {});
  const data = compile('data/rolePrivilegesData.js', { '../utils/stockLocationAccess': access });
  const component = compile('components/RoleManagementModal.jsx', {
    react, 'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    '../mapping/i18n': { useLang: () => ({ t: (key) => key, lang: 'en' }) },
    '../mapping/roles': { useRoles: () => provider.api(), RoleBadge: 'badge' },
    '../data/rolePrivilegesData': data, '../utils/stockLocationAccess': access, './RoleManagementModal.css': {},
    '../api/api': { roleActivityAPI: { report: async () => ({ success: true }) } },
    '../utils/roleActivity': compile('utils/roleActivity.js', {}),
  }).default;
  const flatten = (node) => Array.isArray(node) ? node.flatMap(flatten) : node && typeof node === 'object' ? [node, ...flatten(node.props?.children)] : [];
  return { provider, confirmed: () => confirmed, render: () => { cursor = 0; return flatten(component({ isOpen: true, onClose() {}, users: [] })); } };
}

test('role search and administrator filter narrow the directory', () => {
  const h = modalHarness();
  h.render().find((n) => n.props?.['aria-label'] === 'Search roles').props.onChange({ target: { value: 'designer' } });
  assert.equal(h.render().filter((n) => n.type === 'badge').length, 1);
  h.render().find((n) => n.props?.['aria-label'] === 'Filter roles').props.onChange({ target: { value: 'ADMIN' } });
  assert.equal(h.render().filter((n) => n.type === 'badge').length, 0);
});
test('duplicate prepares a separate draft and protects unsaved changes', () => {
  const h = modalHarness();
  const initialRoleCount = h.provider.api().roles.length;
  h.render().find((n) => n.props?.title === 'Duplicate Designer').props.onClick();
  const draft = h.render();
  assert.ok(draft.some((n) => n.type === 'input' && n.props.value === 'DESIGNER_COPY_1'));
  draft.find((n) => n.props?.['aria-label'] === 'Close').props.onClick();
  assert.equal(h.confirmed(), true);
  assert.equal(h.provider.api().roles.length, initialRoleCount);
  h.render().find((n) => n.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(h.provider.api().roles.length, initialRoleCount + 1);
  assert.ok(h.provider.api().roles.some((r) => r.id === 'DESIGNER_COPY_1'));
});
test('editing an administrator feature switches to effective custom access', () => {
  const h = modalHarness();
  h.render().find((n) => n.props?.title === 'Duplicate IT').props.onClick();
  h.render().find((n) => n.type === 'button' && n.props.className?.includes('tri-btn no-access')).props.onClick();
  h.render().find((n) => n.type === 'form').props.onSubmit({ preventDefault() {} });
  const copy = h.provider.api().roles.find((r) => r.id === 'IT_DEV_COPY_1');
  assert.equal(copy.isAdmin, false);
  assert.ok(Object.values(copy.permissions.features).includes('NO_ACCESS'));
});

test('requested role presets are available without replacing existing permissions', () => {
  const api = harness().api();
  for (const name of ['IT', 'Admin', 'Warehouse', 'Stock Controller', 'Purchase Supervisor', 'Store Manager', 'Assistant Store Manager']) assert.ok(api.roles.some(r => r.name === name), name);
  assert.equal(api.canAccessModule('PURCHASE_SUPERVISOR', 'users'), false);
  assert.equal(api.canModifyFeature('PURCHASE_SUPERVISOR', 'stock_product_delete', 'stock'), false);
  assert.equal(api.canAccessModule('ASSISTANT_STORE_MANAGER', 'users'), false);
});

test('admin transfer and deduction restrictions survive save, reload, and editing', () => {
  const h = harness();
  const permissions = JSON.parse(JSON.stringify(h.api().getEffectivePermissions('ADMIN')));
  permissions.features.stock_transfer_receiving_warehouse = 'NO_ACCESS';
  permissions.features.stock_transfer_warehouse_stock_room = 'READ';
  permissions.features.stock_deduct_warehouse = 'NO_ACCESS';
  assert.equal(h.api().updateRole('ADMIN', { permissions }).success, true);
  const api = harness(h.saved()).api();
  assert.equal(api.isRoleAdmin('ADMIN'), true);
  for (const [feature, level] of Object.entries(permissions.features)) {
    if (!feature.startsWith('stock_transfer_') && !feature.startsWith('stock_deduct_')) continue;
    assert.equal(api.getRolePermission('ADMIN', 'stock', feature), level);
    assert.equal(api.getEffectivePermissions('ADMIN').features[feature], level);
  }
  assert.equal(api.getRolePermission('ADMIN', 'users', 'users_create'), 'MODIFY');
});

test('legacy transfer settings migrate once without restoring explicit denials', () => {
  const seed = JSON.parse(JSON.stringify(harness().defaults));
  const role = seed.find(r => r.id === 'WAREHOUSE_STAFF');
  delete role.permissions.features.stock_transfer_receiving_warehouse;
  role.permissions.features.stock_transfer_warehouse_stock_room = 'NO_ACCESS';
  const h = harness(JSON.stringify(seed));
  assert.equal(h.api().getRolePermission(role.id, 'stock', 'stock_transfer_receiving_warehouse'), 'MODIFY');
  assert.equal(harness(h.saved()).api().getRolePermission(role.id, 'stock', 'stock_transfer_warehouse_stock_room'), 'NO_ACCESS');
});

test('existing admins gain newly available route controls without losing denials', () => {
  const seed = JSON.parse(JSON.stringify(harness().defaults));
  const admin = seed.find(r => r.id === 'ADMIN');
  delete admin.permissions.features.stock_transfer_store_warehouse;
  admin.permissions.features.stock_transfer_warehouse_stock_room = 'NO_ACCESS';
  const api = harness(JSON.stringify(seed)).api();
  assert.equal(api.getRolePermission('ADMIN', 'stock', 'stock_transfer_store_warehouse'), 'MODIFY');
  assert.equal(api.getRolePermission('ADMIN', 'stock', 'stock_transfer_warehouse_stock_room'), 'NO_ACCESS');
});
