const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

// Exercise the actual screen's account/permission wiring before its inventory hooks.
async function screenAccess(activeUser, legacyUser, permission) {
  const access = await import('../src/utils/stockLocationAccess.js');
  let canDeduct, appReads = 0, legacyReads = 0;
  const stop = new Error('Inventory boundary');
  const module = { exports: {} };
  const imports = {
    react: { useCallback: fn => { canDeduct = fn; return fn; } },
    'react-router-dom': { useNavigate: () => () => {}, useLocation: () => ({}) },
    '../../context/LanguageContext': { useLanguage: () => ({ lang: 'en' }) },
    '../../context/ThemeContext': { useTheme: () => ({ isDark: true }) },
    '../../mapping/auth': { useAuth: () => { appReads++; return { user: activeUser }; } },
    '../../context/AuthContext': { useAuth: () => { legacyReads++; return { user: legacyUser }; } },
    '../../mapping/roles': { useRoles: () => ({ getRolePermission: (role, module, feature) => {
      assert.equal(role, activeUser?.role);
      assert.equal(module, 'stock');
      return permission;
    } }) },
    '../../mapping/store': { useStore: () => { throw stop; } },
    '../../utils/stockLocationAccess': access,
  };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/pages/Stock/AddProductRefillLocation.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs' }).code, {
    module, exports: module.exports, require: id => imports[id] || {},
  });
  assert.throws(() => module.exports.default(), error => error === stop);
  assert.equal(appReads, 1);
  assert.equal(legacyReads, 0);
  return canDeduct;
}

test('stock movement screen uses the signed-in admin even when legacy login is empty or stale', async () => {
  for (const legacy of [null, { role: 'SHELF_STAFF' }]) {
    const canDeduct = await screenAccess({ role: 'ADMIN' }, legacy, 'MODIFY');
    assert.equal(canDeduct({ area: 'WAREHOUSE' }), true);
  }
});

test('stale legacy admin cannot grant access to a denied or signed-out account', async () => {
  for (const permission of ['READ', 'NO_ACCESS']) {
    const canDeduct = await screenAccess({ role: 'ADMIN' }, { role: 'ADMIN' }, permission);
    assert.equal(canDeduct({ area: 'WAREHOUSE' }), false);
  }
  const signedOut = await screenAccess(null, { role: 'ADMIN' }, 'MODIFY');
  assert.equal(signedOut({ area: 'WAREHOUSE' }), false);
});
