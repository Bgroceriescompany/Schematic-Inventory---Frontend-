import test from 'node:test';
import assert from 'node:assert/strict';
import { createScannerSession } from '../src/utils/scannerSession.js';
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fakeFactory({ gate, fail } = {}) {
  const instances = [];
  return { instances, create() {
    const instance = { isScanning: false, calls: [], clears: 0, stops: 0,
      async start(selector, config, result) { this.calls.push({ selector, config }); this.result = result; if (gate) await gate.promise; if (fail?.(this.calls.length)) throw fail(this.calls.length); this.isScanning = true; },
      async stop() { this.stops++; this.isScanning = false; }, clear() { this.clears++; }, resume() {},
    }; instances.push(instance); return instance;
  } };
}
test('closing during a pending camera permission/start stops the eventual stream and suppresses results', async () => {
  const gate = deferred(), f = fakeFactory({ gate }), values = [];
  const s = createScannerSession(() => f.create());
  const opening = s.start({ onResult: value => values.push(value) }); await tick();
  const closing = s.stop(); gate.resolve(); await Promise.all([opening, closing]);
  f.instances[0].result('STALE'); assert.deepEqual(values, []);
  assert.equal(f.instances[0].stops, 1); assert.equal(s.instance, null);
});
test('rapid camera switches finish cleanup before opening only the latest selected mobile lens', async () => {
  const gate = deferred(), f = fakeFactory({ gate }); const s = createScannerSession(() => f.create());
  const first = s.start({ onResult() {} }); await tick();
  const middle = s.start({ deviceId: 'front', onResult() {} });
  const last = s.start({ deviceId: 'rear-wide', onResult() {} }); gate.resolve();
  await Promise.all([first, middle, last]);
  assert.equal(f.instances.length, 2); assert.equal(f.instances[0].stops, 1);
  assert.equal(f.instances[1].calls[0].selector, 'rear-wide');
  assert.deepEqual(f.instances[1].calls[0].config.videoConstraints.deviceId, { exact: 'rear-wide' });
  assert.equal(f.instances[1].calls[0].config.qrbox, undefined); await s.stop();
});
test('one detected code is delivered once until scan another resumes the camera', async () => {
  const f = fakeFactory(), values = []; const s = createScannerSession(() => f.create());
  await s.start({ onResult: value => values.push(value) }); const camera = f.instances[0];
  camera.result('123'); camera.result('123'); camera.result('456'); assert.deepEqual(values, ['123']);
  s.resume(); camera.result('456'); assert.deepEqual(values, ['123', '456']); await s.stop();
});
test('older cameras retry without resolution constraints, retaining the selected camera', async () => {
  const f = fakeFactory({ fail: n => n === 1 ? Object.assign(Error('Resolution unsupported'), { name: 'OverconstrainedError' }) : null });
  const s = createScannerSession(() => f.create()); await s.start({ facingMode: 'user', onResult() {} });
  const calls = f.instances[0].calls; assert.equal(calls.length, 2);
  assert.equal(calls[1].config.videoConstraints, undefined); assert.deepEqual(calls[1].selector, { facingMode: 'user' }); await s.stop();
});
test('permission denial does not repeatedly prompt or leave a scanner allocated', async () => {
  const f = fakeFactory({ fail: () => Object.assign(Error('Denied'), { name: 'NotAllowedError' }) });
  const s = createScannerSession(() => f.create()); await assert.rejects(s.start({ onResult() {} }), /Denied/);
  assert.equal(f.instances[0].calls.length, 1); assert.equal(f.instances[0].clears, 1); assert.equal(s.instance, null);
});
test('photo decoding waits for live camera release and always clears its decoder', async () => {
  const f = fakeFactory(), s = createScannerSession(() => f.create()); await s.start({ onResult() {} });
  const text = await s.scanFile({}, async () => { assert.equal(f.instances[0].stops, 1); return 'PHOTO-QR'; });
  assert.equal(text, 'PHOTO-QR'); assert.equal(f.instances[1].clears, 1); assert.equal(s.instance, null);
});
