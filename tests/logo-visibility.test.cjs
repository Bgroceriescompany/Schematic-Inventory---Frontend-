const { test } = require('node:test');
const assert = require('node:assert/strict');
const { transformSync } = require('esbuild');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function harness() {
  let user = { id: 1, role: 'IT_DEV' };
  const saved = new Map();
  const effects = [];
  const module = { exports: {} };
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src/hooks/useLogoVisibility.js'), 'utf8'), { format: 'cjs' }).code;
  vm.runInNewContext(code, {
    module, exports: module.exports, Event: class {},
    localStorage: { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
    window: { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} },
    require: name => name === 'react' ? { useSyncExternalStore: (subscribe, read) => read(), useEffect: fn => effects.push(fn) }
      : name.includes('/auth') ? { useAuth: () => ({ user }) }
      : { useRoles: () => ({ formatRole: () => ({}), isRoleAdmin: role => role === 'IT_DEV' }) },
  });
  return { saved, setUser: value => { user = value; }, render() {
    const result = module.exports.useLogoVisibility();
    effects.splice(0).forEach(fn => fn());
    return result;
  } };
}

test('admin hides logo, logout retains it, and show restores it on login page', () => {
  const h = harness();
  h.render().toggleLogo();
  assert.equal(h.render().logoHidden, true);
  h.setUser(null);
  assert.equal(h.render().logoHidden, true);
  h.render().toggleLogo(); // Signed-out users cannot change the admin choice.
  assert.equal(h.render().logoHidden, true);
  h.setUser({ id: 1, role: 'IT_DEV' });
  h.render().toggleLogo();
  h.setUser(null);
  assert.equal(h.render().logoHidden, false);
});

test('existing hidden account choice migrates to login without toggling twice', () => {
  const h = harness();
  h.saved.set('bg-hide-logo:1', 'true');
  assert.equal(h.render().logoHidden, true);
  h.setUser(null);
  assert.equal(h.render().logoHidden, true);
});

test('staff cannot alter the login preference and admin account choices remain separate', () => {
  const h = harness();
  h.render().toggleLogo();
  h.setUser({ id: 2, role: 'STAFF' });
  assert.equal(h.render().logoHidden, false);
  h.render().toggleLogo();
  assert.equal(h.saved.get('bg-login-hide-logo'), 'true');
  h.setUser({ id: 3, role: 'IT_DEV' });
  assert.equal(h.render().logoHidden, false);
  h.setUser({ id: 1, role: 'IT_DEV' });
  assert.equal(h.render().logoHidden, true);
});

function view(file, hidden) {
  const mod = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module: mod, exports: mod.exports,
    require: id => {
      if (id === 'react' || id === 'react/jsx-runtime' || id === 'lucide-react') return require(id);
      if (id.endsWith('.png')) return 'image.png';
      if (id.endsWith('/DashboardClock')) return { __esModule: true, default: () => null };
      if (id.endsWith('/useLogoVisibility')) return { useLogoVisibility: () => ({ isAdmin: true, logoHidden: hidden, toggleLogo() {} }) };
      if (id.endsWith('/auth')) return { useAuth: () => ({ user: { id: 1, role: 'IT_DEV' }, isLoading: false, sessionExpired: false }) };
      if (id.endsWith('/i18n')) return { useLang: () => ({ lang: 'en', t: key => key, setLang() {} }) };
      if (id.endsWith('/theme')) return { ThemeToggle: () => null };
      if (id.endsWith('/ThemeContext')) return { useTheme: () => ({ theme: 'light' }) };
      if (id.endsWith('/ui')) return { ICONS: {} };
      if (id.endsWith('Dialog')) return { default: () => null };
      throw Error('Unexpected dependency: ' + id);
    },
  });
  return mod.exports.default;
}

test('hidden login branding removes both the logo and every visible brand-name text', () => {
  const hidden = renderToStaticMarkup(React.createElement(view('pages/LoginPage.jsx', true)));
  assert.doesNotMatch(hidden, /B&#x27;Groceries|B'Groceries|auth-brand-badge|auth-brand-name/);
  assert.match(hidden, /auth-form/);
  assert.match(hidden, /Retail Management Platform/);
  const visible = renderToStaticMarkup(React.createElement(view('pages/LoginPage.jsx', false)));
  assert.match(visible, /auth-brand-badge/);
  assert.match(visible, /B&#x27;Groceries/);
});

test('header contains Settings access and no logo-visibility control', () => {
  const Header = view('components/navigation/HeaderNavbar.jsx', false);
  const html = renderToStaticMarkup(React.createElement(Header, {
    user: { fullName: 'Admin' }, activeTabs: [], navLayout: 'top', lang: 'en',
    t: key => key, isTabActive: () => false,
  }));
  assert.match(html, /settings-btn/);
  assert.doesNotMatch(html, /Hide logo|Show logo|Hide branding|Show branding/);
});
