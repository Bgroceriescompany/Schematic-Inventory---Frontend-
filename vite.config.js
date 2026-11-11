import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import basicSsl from '@vitejs/plugin-basic-ssl';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXTENSIONS = ['', '.js', '.jsx', '.ts', '.tsx', '.json', '.css', '.png', '.jpg', '.svg'];

function resolveWithExt(basePath) {
  for (const ext of EXTENSIONS) {
    const fullPath = basePath + ext;
    if (fs.existsSync(fullPath)) {
      try {
        if (fs.statSync(fullPath).isFile()) return fullPath;
      } catch {}
    }
  }
  for (const ext of ['.js', '.jsx', '.ts', '.tsx']) {
    const indexPath = path.join(basePath, 'index' + ext);
    if (fs.existsSync(indexPath)) {
      try {
        if (fs.statSync(indexPath).isFile()) return indexPath;
      } catch {}
    }
  }
  return null;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '');
  const isHttps = mode === 'https' || process.env.HTTPS === 'true';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isHttps ? [basicSsl()] : []),
      {
        name: 'stock-relative-alias',
        resolveId(source) {
          const match = source.match(/^(\.\.\/)+(context|api|data|utils|components|assets|mapping|styles)\/(.*)$/);
          if (match) {
            const folder = match[2];
            const rest = match[3];
            const target = path.resolve(__dirname, 'src', folder, rest);
            const resolved = resolveWithExt(target);
            if (resolved) return resolved;
          }
          return null;
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        // xlsx-js-style probes Readable at startup, even for browser file exports.
        // Explicitly disable its optional Node streaming API without Vite's warning proxy.
        stream: path.resolve(__dirname, 'src/utils/browserStream.js'),
      },
    },
    server: {
      host: true,
      port: 5175,
      strictPort: true,
      allowedHosts: true,
      proxy: {
        '/api': {
          target: process.env.BACKEND_URL || env.BACKEND_URL || 'http://localhost:8083',
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});

