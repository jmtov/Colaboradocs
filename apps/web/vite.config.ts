import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { offlineKit } from '@enrique/offline-kit/vite';
import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';
import { pwaPlugin } from './pwa/pwa.plugin';

// Con NODE_DIR el build es el de una instancia: toma sus archivos públicos de `<NODE_DIR>/public`
// (p. ej. los que enlazan sus documentos, que se sirven sin PIN) y deja la página en
// `<NODE_DIR>/dist`, la carpeta de assets de su wrangler.jsonc. Cada instancia necesita su
// propio build. Sin NODE_DIR, el build usa `apps/web/public` y `apps/web/dist`, como siempre.
const nodeDir = process.env.NODE_DIR ? resolve(process.env.NODE_DIR) : null;

export default defineConfig({
  plugins: [
    solid(),
    pwaPlugin(nodeDir),
    // Service worker con caché del shell. `/documentos/` se sirve sin PIN y es de cada nodo:
    // no se descarga de antemano, se pide cuando se abre. El API siempre va a la red.
    offlineKit({
      prefix: 'colaboradocs',
      navigation: 'spa',
      hashed: ['/assets/'],
      bypass: ['/api/'],
      exclude: [/^documentos\//],
    }),
  ],
  ...(nodeDir
    ? {
        publicDir: join(nodeDir, 'public'),
        build: { outDir: join(nodeDir, 'dist'), emptyOutDir: true },
      }
    : {}),
  resolve: {
    // una sola copia de Solid aunque review-ui venga de otra carpeta
    dedupe: ['solid-js'],
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Solo local: el celular entra por un proxy https que decide quién pasa (dev-proxy, por Tailscale).
    // Para abrirlo a toda la red local, por IP: `DEV_HOST=0.0.0.0 npm run dev:web`.
    host: process.env.DEV_HOST ?? '127.0.0.1',
    port: 4215,
    strictPort: true,
    // En dev el API corre en `wrangler dev` (puerto 4216, fijado en su package.json).
    proxy: { '/api': process.env.API_ORIGIN ?? 'http://localhost:4216' },
  },
  test: { environment: 'node' },
});
