import { fileURLToPath } from 'node:url';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    plugins: [
      cloudflareTest({
        main: './src/index.ts',
        miniflare: {
          compatibilityDate: '2026-07-01',
          // Las `MIGRATION_*` empiezan vacías: las usan las pruebas de migraciones con datos.
          d1Databases: ['DB', 'MIGRATION_DB', 'MIGRATION_EMPTY_DB'],
          durableObjects: {
            LIVE: { className: 'LiveHub', useSQLite: true },
          },
          bindings: {
            TOKEN_SECRET: 'secreto-de-prueba',
            DATA_KEY: 'clave-de-datos-de-prueba-0123456789',
            MIGRATIONS: migrations,
          },
        },
      }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    test: { setupFiles: ['./test/apply-migrations.ts'] },
  };
});
