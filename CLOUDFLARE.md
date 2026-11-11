# Cloudflare frontend + Ubuntu backend

Deploy as **Cloudflare Workers with static assets**. React routes use SPA fallback;
the included Worker forwards /api/* to your Ubuntu backend over HTTPS.
Backend deployment: [DevOps runbook](../Mapping-Backend/README.md).

## Build and deploy

Use Node.js 22 LTS with npm. From the frontend repository:

```bash
npm ci
npm test
npm run build
npm run check:cloudflare
```

Keep `VITE_API_BASE=/api` and `VITE_ALLOW_OFFLINE_LOGIN=false` (included in
.env.production). Never place DB passwords, JWT signing keys or Telegram credentials
in VITE_* variables: those values become public JavaScript.

1. Create/select a Worker in Cloudflare Workers & Pages. The configured Worker name
   is `schematic-inventory---frontend`; edit wrangler.jsonc if yours differs.
2. Configure Git-connected builds:

   | Setting | Value |
   | --- | --- |
   | Root directory | Blank for standalone frontend repo; Mapping-Frontend for combined workspace |
   | Build command | `npm run build` |
   | Deploy command | `npm run deploy:cloudflare` |

3. The Worker runtime variable is configured in `wrangler.jsonc`:
   `BACKEND_URL=https://need-abroad-september-filing.trycloudflare.com`.
   Use a public HTTPS origin with no /api, credentials, query or fragment.
   A build environment variable alone does not supply this Worker binding.
4. Deploy/redeploy. Wrangler applies the configured BACKEND_URL on deployment;
   `keep_vars: true` preserves other dashboard variables. Change BACKEND_URL in
   `wrangler.jsonc` when the backend hostname changes. This trycloudflare.com
   address is a temporary tunnel: keep it running, and update this configuration
   if a new tunnel generates a different hostname.
5. Set backend FRONTEND_ORIGINS to the exact Worker/custom-domain HTTPS origins,
   comma separated, and restart the backend.

For manual deployment authenticate with `npx wrangler login`, build, then run
`npm run deploy:cloudflare`. The API needs a publicly
trusted TLS certificate and must be reachable from Cloudflare. Do not set BACKEND_URL
to the frontend hostname, which would create a proxy loop.

## Verify

```bash
curl --fail-with-body https://need-abroad-september-filing.trycloudflare.com/health
curl --fail-with-body https://schematic-inventory---frontend.tech-bgroceries.workers.dev/health
curl -i https://schematic-inventory---frontend.tech-bgroceries.workers.dev/api/products
```

Health returns `{"status":"UP"}`; the frontend health checks only the Worker.
The products request should return JSON HTTP 401 until logged in. Log in with the
backend bootstrap admin password, change it, verify inventory reads/writes and
refresh a nested route such as /locations. Monitor API health separately.

Missing/invalid BACKEND_URL returns JSON 503; unreachable backend returns JSON 502.
The Worker preserves bearer headers, upload bodies and query strings. Do not cache
/api/* through CDN rules. The Node server/Dockerfile remain for earlier hosting.

This setup uses **Workers**, not Pages. Uploading dist to Pages alone does not run
the included API proxy; Pages would require separate routing configuration.

References: [static assets](https://developers.cloudflare.com/workers/static-assets/),
[SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/),
[Wrangler keep_vars](https://developers.cloudflare.com/workers/wrangler/configuration/).
