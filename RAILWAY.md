# Deploy Frontend on Railway

Deploy this repo as **Frontend** in the same Railway project/environment as **Backend** and
**Postgres**. Docker installs locked dependencies, runs tests, builds React, then starts
the production Node server. It does not use Vite's development server.

1. Commit/push the source, Dockerfile, server.mjs, railway.json and package-lock.json.
   Include staged removals of generated node_modules and dist; local files remain.
2. Add this GitHub repo as a Railway service named **Frontend**. Leave Root Directory,
   Build Command and Start Command blank. Deployment files are at the repository root.
3. Paste `railway.env.example` into Variables:

   ```dotenv
   PORT=8080
   BACKEND_URL=http://${{Backend.RAILWAY_PRIVATE_DOMAIN}}:8080
   ```

4. Backend must use PORT=8080. Adjust the service-name reference if it is not named Backend.
   BACKEND_URL is an origin only, without `/api`.
5. Remove old Railway VITE_API_BASE overrides. Docker sets `/api` and the server forwards
   requests to Backend, preserving authentication headers, query strings and uploads.
6. Generate a public domain targeting port 8080. Copy its exact HTTPS origin into Backend's
   FRONTEND_ORIGINS without a trailing slash, then apply/redeploy Backend.
7. Open the frontend domain and sign in using Backend's bootstrap admin credentials.
   Complete the password change. Restored databases use their existing accounts.

`/health` checks this web server. Client-side routes serve React; missing assets return 404.
Production cannot sign in with local demo credentials when Backend is unavailable.

## Push

```powershell
git add -A
git commit -m "Prepare Railway production deployment"
git push origin HEAD
```

Future pushes to the connected branch trigger Railway deployment. Changing BACKEND_URL only
needs a redeploy. API 502: check the private backend domain, port, health and shared environment.
API 403: check login and the exact FRONTEND_ORIGINS value on Backend.

Local production preview after `npm run build`:

```powershell
$env:BACKEND_URL='http://localhost:8083'
$env:PORT='8085'
npm start
```

If combining repositories later, use Root Directory `/Mapping-Frontend` and Config File Path
`/Mapping-Frontend/railway.json`. The current standalone repo needs no subdirectory setting.

References: [Dockerfiles](https://docs.railway.com/builds/dockerfiles),
[private networking](https://docs.railway.com/networking/private-networking).
