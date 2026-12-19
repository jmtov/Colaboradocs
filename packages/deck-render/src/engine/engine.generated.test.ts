import { describe, expect, it } from 'vitest';
// @ts-expect-error: script de Node en JS, sin tipos
import { bundleStandalone } from '../../scripts/bundle-standalone.mjs';
import { ENGINE_JS } from './standalone.generated';

describe('script del documento autónomo', () => {
  it('es el motor actual: si cambia el código, se regenera con `npm run build:engine`', async () => {
    const fresh: string = await bundleStandalone();
    expect(JSON.stringify(ENGINE_JS)).toBe(JSON.stringify(fresh));
  });

  it('cabe dentro de un <script> sin cerrarlo ni entrar en el modo de comentarios', () => {
    expect(ENGINE_JS.toLowerCase()).not.toContain('</script');
    expect(ENGINE_JS).not.toContain('<!--');
  });

  it('es ASCII (no depende de la codificación del documento) y se ejecuta solo, sin exportar nada', () => {
    // biome-ignore lint/suspicious/noControlCharactersInRegex: se buscan los caracteres fuera de ASCII
    expect(ENGINE_JS).toMatch(/^[\x00-\x7f]*$/);
    expect(ENGINE_JS).toMatch(/^("use strict";\s*)?\(\(\) => \{/);
    expect(ENGINE_JS).not.toMatch(/\bexport\b|\bimport\s/);
  });
});
