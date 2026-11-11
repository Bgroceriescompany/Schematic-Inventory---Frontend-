const path = require('node:path');
const { build } = require('esbuild');
const root = path.resolve(__dirname, '../..');
const fixture = {
  zones: ['STORE', 'STOCK_ROOM', 'WAREHOUSE'].map((area, i) => ({ id: `z${i}`, area, number: i + 1, code: `QA-${area}`, nameEn: `${area} test zone`, nameKm: `${area} test zone` })),
  tables: [0, 1, 2].map(i => ({ id: `t${i}`, zoneId: `z${i}`, number: 1, code: 'A01', nameEn: 'Aisle 1', nameKm: 'Aisle 1' })),
  floors: [0, 1, 2].map(i => ({ id: `f${i}`, tableId: `t${i}`, number: 1, code: 'B01' })),
  blocks: [0, 1, 2].map(i => ({ id: `b${i}`, floorId: `f${i}`, number: 1, code: `QA-LOCATION-${i}`, productId: null })),
  products: [], mappings: [], locationCodes: [],
};

async function bundle(browser = false, pageSource, database = fixture) {
  return (await build({
    stdin: { contents: `import React from 'react';
      import LocationsPage from './src/pages/LocationsPage.jsx';
      import { LangProvider } from './src/mapping/i18n.jsx';
      import { ThemeProvider } from './src/mapping/theme.jsx';
      export function Runtime() { return <ThemeProvider><LangProvider><LocationsPage /></LangProvider></ThemeProvider>; }
      ${browser ? "import { createRoot } from 'react-dom/client'; createRoot(document.getElementById('root')).render(<Runtime />);" : ''}`,
      resolveDir: root, loader: 'jsx', sourcefile: 'locations-runtime.jsx' },
    bundle: true, write: false, platform: browser ? 'browser' : 'node', format: browser ? 'iife' : 'cjs', jsx: 'automatic',
    ...(!browser ? { packages: 'external' } : {}),
    external: browser ? [] : ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime'],
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
    loader: { '.png': 'dataurl', '.svg': 'dataurl', '.css': 'empty' },
    plugins: [{ name: 'locations-runtime-dependencies', setup(build) {
      build.onLoad({ filter: /[\\/]mapping[\\/](auth|roles|useStockAccess|store)\.(jsx|js)$/ }, args => {
        const name = path.basename(args.path).split('.')[0];
        const contents = {
          auth: `export const useAuth = () => ({ user: { role: 'ADMIN' } });`,
          roles: `export const useRoles = () => ({ canModifyModule: () => true, isRoleAdmin: () => true, getRolePermission: () => 'MODIFY' });`,
          useStockAccess: `export const useStockAccess = () => ({ canArea: () => true, canImportAll: true, canOpen: () => true });`,
          store: `import { useState } from 'react'; export const useStore = () => {
            const [db, setDb] = useState(${JSON.stringify(database)});
            return { db, act: fn => { const result = fn(db); if (!result.error) setDb(result.db); return result.error; },
              deleteHierarchyEntity: async fn => { if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('failDelete')) throw new Error('Test server rejected deletion'); setDb(fn(db).db); },
              reset() {}, importPlanogram() {}, viewLocationProducts() {}, setActiveTab() {}, globalSearchQuery: '', setGlobalSearchQuery() {} };
          };`,
        }[name];
        return { contents, loader: 'jsx', resolveDir: path.dirname(args.path) };
      });
      if (pageSource) build.onLoad({ filter: /[\\/]pages[\\/]LocationsPage.jsx$/ }, args => ({ contents: pageSource, loader: 'jsx', resolveDir: path.dirname(args.path) }));
    } }],
  })).outputFiles[0].text;
}
module.exports = { bundle };
