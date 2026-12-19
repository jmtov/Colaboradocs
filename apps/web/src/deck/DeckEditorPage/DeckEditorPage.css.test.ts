import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  join(import.meta.dirname, '../DeckStage/DeckStage.module.css'),
  'utf8',
);

describe('la barra y la hoja del panel', () => {
  it('la barra va por encima de la hoja (z-chrome), así la hoja no necesita medir dónde empieza', () => {
    expect(css).toMatch(/\.bars \{[^}]*z-index:\s*var\(--z-chrome\)/);
  });
});
