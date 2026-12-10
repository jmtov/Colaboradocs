import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  new URL('./TasksTab.module.css', import.meta.url),
  'utf8',
);

describe('TasksTab.module.css: vista en columnas', () => {
  it('las columnas van una al lado de otra, se deslizan de lado y se detienen al borde', () => {
    expect(css).toMatch(
      /\.sections\[data-layout="columns"\]\s*\{[^}]*display:\s*flex[^}]*overflow-x:\s*auto[^}]*scroll-snap-type:\s*x mandatory/,
    );
  });

  it('cada columna es casi todo el ancho en el celular (asoma la siguiente) y ya no se limita a 780px', () => {
    expect(css).toMatch(
      /\.sections\[data-layout="columns"\] > \.group\s*\{[^}]*flex:\s*1 0 min\(85%,\s*24rem\)[^}]*max-width:\s*none[^}]*scroll-snap-align:\s*start/,
    );
  });

  it('hay un hueco al final en pantallas angostas para que la última columna también llegue al borde izquierdo', () => {
    expect(css).toMatch(
      /@media \(width <= 640px\)\s*\{[^}]*data-layout="columns"\]::after/,
    );
  });
});
