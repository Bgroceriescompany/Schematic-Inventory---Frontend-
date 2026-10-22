import http from 'node:http';
import https from 'node:https';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
};
const hopHeaders = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade',
  'proxy-authenticate', 'proxy-authorization', 'te', 'trailer'];

function withoutHopHeaders(headers) {
  const result = { ...headers };
  for (const name of String(headers.connection || '').split(',')) delete result[name.trim().toLowerCase()];
  for (const name of hopHeaders) delete result[name];
  return result;
}

export function createApp({ backendUrl, staticRoot = fileURLToPath(new URL('./dist', import.meta.url)) }) {
  if (!backendUrl) throw new Error('Set BACKEND_URL to your Railway backend origin (for example http://backend.railway.internal:8080).');
  const backend = new URL(backendUrl);
  if (!['http:', 'https:'].includes(backend.protocol) || backend.username || backend.password ||
      backend.pathname !== '/' || backend.search || backend.hash) {
    throw new Error('BACKEND_URL must be an HTTP(S) origin without credentials or an /api suffix.');
  }
  const root = path.resolve(staticRoot);
  return http.createServer(async (req, res) => {
    const requestUrl = new URL(req.url, 'http://localhost');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (requestUrl.pathname === '/api' || requestUrl.pathname.startsWith('/api/')) {
      const target = new URL(backend);
      target.pathname = requestUrl.pathname;
      target.search = requestUrl.search;
      const headers = withoutHopHeaders(req.headers);
      headers.host = backend.host;
      headers['x-forwarded-host'] = req.headers.host;
      headers['x-forwarded-proto'] = req.headers['x-forwarded-proto'] || 'http';
      const upstream = (backend.protocol === 'https:' ? https : http).request(target, {
        method: req.method, headers, timeout: 120_000,
      }, (response) => {
        res.writeHead(response.statusCode, withoutHopHeaders(response.headers));
        response.on('error', () => res.destroy());
        response.pipe(res);
      });
      upstream.on('timeout', () => upstream.destroy(new Error('Backend timeout')));
      upstream.on('error', () => {
        if (res.headersSent) return res.destroy();
        res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ success: false, message: 'Backend unavailable. Please try again shortly.', data: null }));
      });
      req.on('aborted', () => upstream.destroy());
      res.on('close', () => { if (!res.writableFinished) upstream.destroy(); });
      req.pipe(upstream);
      return;
    }

    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      return res.end();
    }
    if (requestUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : '{"status":"UP"}');
    }
    try {
      const decodedPath = decodeURIComponent(requestUrl.pathname);
      let file = path.resolve(root, '.' + decodedPath);
      if (file !== root && !file.startsWith(root + path.sep)) {
        res.writeHead(403);
        return res.end();
      }
      let info = await stat(file).catch(() => null);
      if (!info?.isFile()) {
        // Client-side routes use index.html; missing assets must remain 404s.
        if (path.extname(decodedPath)) {
          res.writeHead(404);
          return res.end();
        }
        file = path.join(root, 'index.html');
        info = await stat(file);
      }
      res.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(file)] || 'application/octet-stream',
        'Content-Length': info.size,
        'Cache-Control': file.includes(path.sep + 'assets' + path.sep) ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch (error) {
      res.writeHead(error instanceof URIError ? 400 : 500);
      res.end();
    }
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const app = createApp({ backendUrl: process.env.BACKEND_URL });
  const port = Number(process.env.PORT || 8080);
  app.listen(port, '0.0.0.0', () => console.log(`Frontend listening on port ${port}`));
  process.on('SIGTERM', () => app.close(() => process.exit(0)));
  process.on('SIGINT', () => app.close(() => process.exit(0)));
}
