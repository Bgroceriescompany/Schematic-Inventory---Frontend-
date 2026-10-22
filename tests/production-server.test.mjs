import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';

async function listen(server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}
async function close(server) {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

test('production server serves routes, assets and forwards authenticated API requests', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'mapping-web-'));
  await mkdir(path.join(directory, 'assets'));
  await writeFile(path.join(directory, 'index.html'), '<h1>Store mapping</h1>');
  await writeFile(path.join(directory, 'assets/app-test.js'), 'console.log("ready")');
  const backend = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ url: req.url, method: req.method, auth: req.headers.authorization, body }));
  });
  const backendUrl = await listen(backend);
  const app = createApp({ backendUrl, staticRoot: directory });
  const origin = await listen(app);
  try {
    assert.deepEqual(await (await fetch(origin + '/health')).json(), { status: 'UP' });
    assert.match(await (await fetch(origin + '/stock/products')).text(), /Store mapping/);
    const asset = await fetch(origin + '/assets/app-test.js');
    assert.match(asset.headers.get('content-type'), /javascript/);
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.equal((await fetch(origin + '/assets/missing.js')).status, 404);
    const head = await fetch(origin + '/', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const response = await fetch(origin + '/api/products?name=rice', {
      method: 'POST', headers: { Authorization: 'Bearer example', 'Content-Type': 'application/json' },
      body: '{"quantity":5}',
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
      url: '/api/products?name=rice', method: 'POST', auth: 'Bearer example', body: '{"quantity":5}',
    });
    await close(backend);
    assert.equal((await fetch(origin + '/api/products')).status, 502);
  } finally {
    await close(app);
    if (backend.listening) await close(backend);
    await rm(directory, { recursive: true, force: true });
  }
});

test('production server rejects missing or invalid backend configuration', () => {
  for (const backendUrl of [undefined, 'ftp://example.com', 'https://example.com/api', 'https://user:pass@example.com']) {
    assert.throws(() => createApp({ backendUrl }));
  }
});
