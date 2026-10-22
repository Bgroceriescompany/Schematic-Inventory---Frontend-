import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { forwardApi } from '../cloudflare/worker.mjs';

test('Cloudflare proxy preserves API paths, credentials, query strings and uploads', async () => {
  const request = new Request('https://store.example/api/import?dryRun=true', {
    method: 'POST', body: 'upload content',
    headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/octet-stream', Origin: 'https://store.example' },
  });
  const response = await forwardApi(request, { BACKEND_URL: 'https://backend.example' }, async outgoing => {
    assert.equal(outgoing.url, 'https://backend.example/api/import?dryRun=true');
    assert.equal(outgoing.headers.get('Authorization'), 'Bearer test-token');
    assert.equal(outgoing.headers.get('Origin'), 'https://store.example');
    assert.equal(outgoing.headers.get('X-Forwarded-Host'), 'store.example');
    assert.equal(outgoing.redirect, 'manual');
    assert.equal(await outgoing.text(), 'upload content');
    return Response.json({ success: true }, { status: 201 });
  });
  assert.equal(response.status, 201);
});

test('Cloudflare API errors stay JSON rather than returning the SPA HTML', async () => {
  const request = new Request('https://store.example/api/products');
  for (const BACKEND_URL of [undefined, 'http://localhost', 'https://backend.example/api']) {
    assert.equal((await forwardApi(request, { BACKEND_URL })).status, 503);
  }
  const response = await forwardApi(request, { BACKEND_URL: 'https://backend.example' }, async () => { throw Error('offline'); });
  assert.equal(response.status, 502);
  assert.match(response.headers.get('content-type'), /json/);
});

test('Cloudflare serves static assets and health separately from API routing', async () => {
  const env = { ASSETS: { fetch: async () => new Response('<html>Store</html>') } };
  assert.deepEqual(await (await worker.fetch(new Request('https://store.example/health'), env)).json(), { status: 'UP' });
  assert.match(await (await worker.fetch(new Request('https://store.example/products'), env)).text(), /Store/);
});
