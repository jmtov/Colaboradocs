import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  join(import.meta.dirname, 'CollapsibleSection.module.css'),
  'utf8',
);

const title = readFileSync(
  join(import.meta.dirname, '../Title/Title.module.css'),
  'utf8',
);

describe('CollapsibleSection en el celular', () => {
  it('el título se alinea a la izquierda (el botón lo centra por defecto)', () => {
    expect(css).toMatch(/\.toggle \{[^}]*text-align:\s*left/);
  });

  it('icono, título, contador y chevron van en una sola fila: sin grid ni media query que baje el contador', () => {
    expect(css).not.toMatch(/inline-grid|grid-row|@media/);
    expect(css).toMatch(/\.toggle \{[^}]*display:\s*inline-flex/);
    // el contador (el `note` del Title) no parte línea ni se encoge
    expect(title).toMatch(/\.note \{[^}]*white-space:\s*nowrap/);
  });
});
