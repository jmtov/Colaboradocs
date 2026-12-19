import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLOR_VARS, MAX_CATEGORIES, TOKEN_NAMES } from './theme.constants';

/** La tabla de `ESQUEMA.md` («Variables de estilo») es la documentación de estas variables. */
const doc = readFileSync(new URL('../../ESQUEMA.md', import.meta.url), 'utf8');

/** Variables de la primera columna de las tablas de la sección (`| \`--x\` | …`). */
const section = doc.slice(doc.indexOf('## Variables de estilo'));
const documented = new Set(
  [...section.matchAll(/^\| `(--[\w-]+)` \|/gm)].map((m) => m[1]),
);

describe('ESQUEMA.md: variables de estilo', () => {
  const expected = [
    ...TOKEN_NAMES.map((name) => `--${name}`),
    ...Object.values(COLOR_VARS),
  ];

  it.each(expected)('documenta %s', (name) => {
    expect(
      documented.has(name),
      `documenta \`${name}\` en ESQUEMA.md («Variables de estilo»)`,
    ).toBe(true);
  });

  it('no lista variables que ya no existen', () => {
    const known = new Set(expected);
    const stale = [...documented].filter((name) => !known.has(name));
    expect(
      stale,
      `quita de ESQUEMA.md las variables que ya no existen: ${stale.join(', ')}`,
    ).toEqual([]);
  });

  it('menciona los colores de categoría', () => {
    expect(doc).toContain(`--cat-${MAX_CATEGORIES}`);
  });
});
