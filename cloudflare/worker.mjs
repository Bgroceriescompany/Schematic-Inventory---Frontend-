export async function forwardApi(request, env, fetchBackend = fetch) {
  let backend;
  try {
    backend = new URL(env.BACKEND_URL);
    if (backend.protocol !== 'https:' || backend.username || backend.password ||
        backend.pathname !== '/' || backend.search || backend.hash) throw new Error();
  } catch {
    return Response.json({ success: false, message: 'Set BACKEND_URL to the Railway backend HTTPS origin, without /api.' }, { status: 503 });
  }
  const source = new URL(request.url);
  backend.pathname = source.pathname;
  backend.search = source.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.set('X-Forwarded-Host', source.host);
  headers.set('X-Forwarded-Proto', source.protocol.slice(0, -1));
  try {
    return await fetchBackend(new Request(backend, new Request(request, { headers, redirect: 'manual' })));
  } catch {
    return Response.json({ success: false, message: 'Backend unavailable. Please try again shortly.' }, { status: 502 });
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/health') return Response.json({ status: 'UP' });
    if (pathname === '/api' || pathname.startsWith('/api/')) return forwardApi(request, env);
    return env.ASSETS.fetch(request);
  },
};
