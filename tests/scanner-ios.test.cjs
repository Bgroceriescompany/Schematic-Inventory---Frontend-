const test = require('node:test');
const assert = require('node:assert/strict');

test('camera list refresh never opens a second camera stream', async () => {
  const { listActiveCameraDevices } = await import('../src/utils/scannerUtils.js');
  const devices = await listActiveCameraDevices({
    getUserMedia() { throw Error('A second camera stream would interrupt scanning'); },
    enumerateDevices: async () => [
      { kind: 'videoinput', deviceId: 'rear', label: 'Back Camera' },
      { kind: 'audioinput', deviceId: 'mic', label: 'Microphone' },
    ],
  });
  assert.deepEqual(devices, [{ id: 'rear', label: 'Back Camera' }]);
});

test('camera discovery tolerates browsers without enumeration', async () => {
  const { listActiveCameraDevices } = await import('../src/utils/scannerUtils.js');
  assert.deepEqual(await listActiveCameraDevices({}), []);
});
