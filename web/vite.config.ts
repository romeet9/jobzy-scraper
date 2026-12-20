import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve, normalize } from 'node:path';

// In development, serve the scraper's ../data folder at /data so the app reads the same files as on GitHub Pages.
const DATA = resolve(__dirname, '../data');
function devData(): Plugin {
  return {
    name: 'jobzy-dev-data',
    configureServer(server) {
      server.middlewares.use('/data', (req, res, next) => {
        const file = normalize(resolve(DATA, '.' + decodeURIComponent((req.url || '').split('?')[0])));
        if (!file.startsWith(DATA) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', 'application/json');
        createReadStream(file).pipe(res);
      });
    },
  };
}

// Built into ../next, served by GitHub Pages at /jobzy-scraper/next/ next to the classic site.
export default defineConfig({
  base: './',
  plugins: [react(), devData()],
  build: { outDir: '../next', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
