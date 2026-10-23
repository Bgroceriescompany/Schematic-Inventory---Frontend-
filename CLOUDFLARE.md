# Deploy Frontend to Cloudflare Workers

The supplied log shows a successful Vite build followed by a Wrangler failure parsing
vite.config.js. The repository now supplies an explicit wrangler.jsonc, Worker entry point
and asset directory, so Wrangler does not need to infer a deployment from the Vite config.
Wrangler is pinned to 4.151.3 in package-lock.json, matching the failing deployment log.

## Existing Git-connected Worker

1. Commit/push all frontend changes, including wrangler.jsonc, cloudflare/worker.mjs,
   package.json and package-lock.json.
2. In Cloudflare > Workers & Pages > your Worker > Settings > Builds, set:

   | Setting | Value |
   | --- | --- |
   | Root directory | Repository root (blank or `/`) |
   | Build command | `npm run build` |
   | Deploy command | `npm run deploy:cloudflare` |

3. The name in wrangler.jsonc is `schematic-inventory---frontend`. If your existing Worker
   has another name, change that field to match it before pushing.
4. In Worker Settings > Variables and Secrets, add the runtime text variable:
   `BACKEND_URL=https://YOUR-BACKEND.onrender.com`. It must be a public HTTPS origin
   without `/api`. A Railway public HTTPS URL also works; a railway.internal address does not.
5. Redeploy. You can deploy the assets before the backend is available; `/api` returns a
   descriptive JSON 503 until BACKEND_URL is configured.
6. Set Backend's FRONTEND_ORIGINS to this Worker's exact HTTPS origin, then redeploy Backend.
   Keep VITE_API_BASE=/api, as provided by .env.production, and remove stale build overrides.

Client-side routes use the SPA fallback. `/api` routes go to the Worker first, preserving
authorization headers and uploads. `/health` returns a web-server health response.
The Node server and Dockerfile are for Railway hosting; Cloudflare runs cloudflare/worker.mjs.

## Local checks

```powershell
npm ci
npm test
npm run build
npm run check:cloudflare
```

The last command bundles a deployment dry run without publishing. For a manual deployment,
authenticate Wrangler to your Cloudflare account and run `npm run deploy:cloudflare` after
building. The 500 kB Vite chunk warning in the log did not cause the deployment failure.

These instructions target **Workers Builds**, matching the `wrangler deploy` log supplied.
If using Cloudflare Pages instead, choose the Vite preset, `npm run build`, output `dist`,
and do not run the Workers deploy command; Pages needs its own API routing configuration.

References: [Cloudflare static assets](https://developers.cloudflare.com/workers/static-assets/),
[SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/).
