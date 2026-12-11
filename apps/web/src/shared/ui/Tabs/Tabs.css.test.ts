import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./Tabs.module.css', import.meta.url), 'utf8');

describe('Tabs.module.css', () => {
  it('la barra se desplaza solo de lado: sin scroll vertical y sin barra visible', () => {
    // Antes, `overflow-x: auto` con un indicador de `bottom: -1px` mostraba una barra de scroll vertical.
    expect(css).toMatch(/\.tabs \{[^}]*overflow:\s*auto hidden/);
    expect(css).toMatch(/\.tabs \{[^}]*scrollbar-width:\s*none/);
    expect(css).not.toMatch(/bottom:\s*-1px;\s*left/);
  });
});

describe('la línea de los tabs', () => {
  it('va de lado a lado: la barra a ancho completo lleva el trazo; los tabs, el ancho y los márgenes de la página', () => {
    expect(css).toMatch(
      /\.bar \{[^}]*border-bottom:\s*var\(--border-w\) solid var\(--line\)/,
    );
    expect(css).not.toMatch(/\.bar \{[^}]*max-width/);
    expect(css).toMatch(/\.tabs \{[^}]*max-width:\s*var\(--page-max\)/);
    expect(css).toMatch(/\.tabs \{[^}]*padding-inline:\s*var\(--gutter\)/);
  });
});

describe('alineación a la izquierda', () => {
  it('el primer tab no se corre: su caja arranca en el borde izquierdo del contenido, como las tarjetas', () => {
    expect(css).not.toMatch(/first-child/);
  });
});
