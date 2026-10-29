import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer } from 'vite';

test('shared development origin proxies authenticated actions to the host backend', async () => {
  const backend = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ path: req.url, auth: req.headers.authorization, body }));
  });
  await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
  const app = await createServer({
    mode: 'development',
    server: { host: '127.0.0.1', port: 0, strictPort: false, open: false,
      proxy: { '/api': { target: `http://127.0.0.1:${backend.address().port}`, changeOrigin: true } } },
  });
  try {
    await app.listen();
    const origin = `http://127.0.0.1:${app.httpServer.address().port}`;
    const source = await (await fetch(origin + '/src/mapping/api.js')).text();
    assert.match(source, /"VITE_API_BASE"\s*:\s*"\/api"/);
    const result = await (await fetch(origin + '/api/stock/transfer', {
      method: 'POST', headers: { Authorization: 'Bearer proxy-test', Host: 'laptop.ngrok-free.dev', 'Content-Type': 'application/json' },
      body: '{"qty":3}',
    })).json();
    assert.deepEqual(result, { path: '/api/stock/transfer', auth: 'Bearer proxy-test', body: '{"qty":3}' });
  } finally {
    await app.close();
    backend.closeAllConnections();
    await new Promise(resolve => backend.close(resolve));
  }
});
