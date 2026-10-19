const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const mod = { exports: {} };
vm.runInNewContext(buildSync({ entryPoints: [path.join(__dirname, '../src/utils/themePreference.js')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, { module: mod, exports: mod.exports });
const { readThemePreference, saveThemePreference } = mod.exports;
const storage = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) }; };
test('unset preferences continue following the system; explicit choices and resets persist', () => {
  const s = storage(); assert.equal(readThemePreference(s), null);
  saveThemePreference(s, 'dark'); assert.equal(readThemePreference(s), 'dark');
  assert.equal(s.getItem('store_mapping_theme'), 'dark');
  saveThemePreference(s, 'light'); assert.equal(readThemePreference(s), 'light');
  saveThemePreference(s, null); assert.equal(readThemePreference(s), null);
});
test('invalid preferences fall back to valid legacy values; denied storage does not throw', () => {
  const s = storage(); s.setItem('app-theme', 'invalid'); s.setItem('store_mapping_theme', 'dark');
  assert.equal(readThemePreference(s), 'dark');
  const denied = { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); }, removeItem() { throw Error('denied'); } };
  assert.equal(readThemePreference(denied), null); assert.doesNotThrow(() => saveThemePreference(denied, 'light'));
});
const luminance = hex => {
  const c = hex.replace('#', '').match(/../g).map(s => parseInt(s, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
};
const ratio = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
test('shared text and muted text meet 4.5:1 contrast on all main surfaces in both themes', () => {
  const css = fs.readFileSync(path.join(__dirname, '../src/styles/theme-consistency.css'), 'utf8');
  for (const theme of ['light', 'dark']) {
    const block = css.match(new RegExp("body\\[data-theme='" + theme + "'\\] \\{([^}]+)"))[1];
    const colors = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[a-f\d]{6});/gi)].map(m => [m[1], m[2]]));
    for (const text of ['text', 'text-muted', 'text-subtle']) for (const bg of ['surface', 'surface-sunken', 'background']) {
      assert.ok(ratio(colors[text], colors[bg]) >= 4.5, `${theme}: ${text} on ${bg}`);
    }
    assert.ok(ratio(colors['on-primary'], '#77bc1f') >= 4.5);
  }
});
