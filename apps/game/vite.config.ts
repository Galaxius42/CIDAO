import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// CONTENT_DIR : les tests e2e servent la même copie du contenu que le serveur de test.
const CONTENT_DIR = path.resolve(process.env.CONTENT_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../content'));

const MIME: Record<string, string> = {
  '.json': 'application/json',
  '.tmj': 'application/json',
  '.png': 'image/png',
};

/**
 * Sert le dossier `content/` (contenu pédagogique, séparé du moteur) sous `/content`
 * en développement, et le copie dans `dist/content` au build. En production, Caddy
 * peut aussi le servir directement depuis le volume de contenu.
 */
function contentPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'elementa-content',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/content', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]!);
        const file = path.join(CONTENT_DIR, rel);
        if (!file.startsWith(CONTENT_DIR) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      cpSync(CONTENT_DIR, path.join(outDir, 'content'), { recursive: true });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), contentPlugin()],
  server: {
    // Autorise le partage temporaire par tunnel (pnpm dev:share + cloudflared).
    allowedHosts: ['.trycloudflare.com', '.pinggy.link', '.loca.lt'],
    proxy: { '/api': { target: process.env.API_PROXY ?? 'http://localhost:3001', ws: true } },
  },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: (id: string) => (id.includes('node_modules/phaser') ? 'phaser' : undefined),
      },
    },
  },
});
