import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** El texto del script autónomo: motor + adaptador, en un IIFE sin dependencias y sin minificar. */
export async function bundleStandalone() {
  const result = await build({
    entryPoints: [
      fileURLToPath(
        new URL('../src/engine/standalone.entry.ts', import.meta.url),
      ),
    ],
    // los comentarios con la ruta de cada módulo salen relativos a esta carpeta, no a donde se corra el script
    absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2020',
    platform: 'browser',
    legalComments: 'none',
    charset: 'ascii',
    logLevel: 'silent',
  });
  const file = result.outputFiles[0];
  if (!file) throw new Error('esbuild no produjo salida.');
  return file.text;
}
