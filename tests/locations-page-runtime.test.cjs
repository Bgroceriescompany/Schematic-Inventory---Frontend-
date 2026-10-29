const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { bundle } = require('./helpers/locations-runtime.cjs');

test('Locations page renders with the main app providers and no Stock language provider', async () => {
  const module = { exports: {} };
  vm.runInNewContext(await bundle(), { module, exports: module.exports, require, console,
    localStorage: { getItem: () => null }, navigator: { userAgent: 'runtime-test' } });
  const html = renderToStaticMarkup(React.createElement(module.exports.Runtime));
  assert.match(html, /QA-LOCATION-0/);
  assert.match(html, /QA-STORE/);
  assert.doesNotMatch(html, /Something went wrong|useLanguage must be used/);
});
