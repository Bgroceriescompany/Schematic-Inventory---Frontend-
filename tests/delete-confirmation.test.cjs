const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

function setup(lang = 'en') {
  const document = { documentElement: { lang } };
  class Element extends EventTarget {
    constructor(tag) { super(); this.tag = tag; this.children = []; this.style = {}; this.attributes = {}; }
    setAttribute(name, value) { this.attributes[name] = value; }
    append(...elements) { this.children.push(...elements); elements.forEach(el => { el.parent = this; }); }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { if (this.open) { this.open = false; this.dispatchEvent(new Event('close')); } }
    remove() { this.parent.children = this.parent.children.filter(el => el !== this); }
    getBoundingClientRect() { return { left: 10, right: 100, top: 10, bottom: 100 }; }
    click() { this.dispatchEvent(new Event('click')); }
  }
  document.createElement = tag => new Element(tag);
  document.body = new Element('body');
  document.body.style.overflow = 'auto';
  const trigger = new Element('button');
  document.activeElement = trigger;
  const mod = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/utils/confirmDelete.js'), 'utf8'), { format: 'cjs' }).code, {
    module: mod, exports: mod.exports, document, require: () => ({}),
  });
  const dialog = () => document.body.children[0];
  const buttons = () => dialog().children[2].children;
  return { document, trigger, dialog, buttons, request: mod.exports.requestDeleteConfirmation };
}

test('delete confirmation defaults to Cancel and never accepts without Confirm Delete', async () => {
  const app = setup();
  let mutations = 0;
  const pending = app.request('Delete product PRD-0001?').then(yes => { if (yes) mutations++; });
  assert.equal(mutations, 0);
  assert.equal(app.document.activeElement, app.buttons()[0]);
  assert.equal(app.buttons()[1].textContent, 'Confirm Delete');
  assert.equal(app.document.body.style.overflow, 'hidden');
  app.buttons()[0].click();
  await pending;
  assert.equal(mutations, 0);
  assert.equal(app.dialog(), undefined);
  assert.equal(app.document.activeElement, app.trigger);
  assert.equal(app.document.body.style.overflow, 'auto');
});

test('explicit confirmation resolves once and blocks duplicate prompts', async () => {
  const app = setup();
  const pending = app.request('Delete mapping?');
  assert.equal(await app.request('Second delete'), false);
  assert.equal(app.document.body.children.length, 1);
  app.buttons()[1].click();
  assert.equal(await pending, true);
  const next = app.request('Another deletion');
  app.buttons()[0].click();
  assert.equal(await next, false);
});

test('Escape and backdrop dismissal cancel the pending delete', async () => {
  const app = setup();
  let pending = app.request();
  app.dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.equal(await pending, false);
  pending = app.request();
  const click = new Event('click');
  Object.assign(click, { clientX: 0, clientY: 0 });
  app.dialog().dispatchEvent(click);
  assert.equal(await pending, false);
});

test('confirmation uses Khmer labels and renders item text without parsing HTML', async () => {
  const app = setup('km');
  const item = '<img src=x onerror=alert(1)>';
  const pending = app.request({ en: 'Delete', kh: item });
  assert.equal(app.dialog().children[1].textContent, item);
  assert.equal(app.dialog().children[1].children.length, 0);
  assert.equal(app.buttons()[1].textContent, 'បញ្ជាក់ការលុប');
  app.buttons()[0].click();
  assert.equal(await pending, false);
});
