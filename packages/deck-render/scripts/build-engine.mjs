// Empaqueta el motor del deck + su adaptador para el documento autónomo y lo escribe como texto en
// `src/engine/standalone.generated.ts`. Una sola implementación: el motor de verdad (`engine.ts`) es
// el mismo que usa la web inline; este script solo lo convierte en un `<script>`.
//   npm run build:engine -w @colaboradocs/deck-render
// `engine.generated.test.ts` falla si el archivo generado no coincide con el código actual.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundleStandalone } from './bundle-standalone.mjs';

const target = fileURLToPath(
  new URL('../src/engine/standalone.generated.ts', import.meta.url),
);
const code = await bundleStandalone();
writeFileSync(
  target,
  `// GENERADO por scripts/build-engine.mjs (npm run build:engine). No se edita a mano.\n// biome-ignore-all lint/suspicious/noTemplateCurlyInString: es texto de un script, no una plantilla\n// Motor del deck + adaptador temporal del iframe, como texto para el \`<script>\` del documento autónomo.\nexport const ENGINE_JS =\n  ${JSON.stringify(code)};\n`,
);
console.log(`Escrito ${target} (${code.length} caracteres)`);
