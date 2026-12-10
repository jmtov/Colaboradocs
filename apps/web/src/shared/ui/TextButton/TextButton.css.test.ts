import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  new URL('./TextButton.module.css', import.meta.url),
  'utf8',
);

describe('TextButton.module.css', () => {
  it('la línea crece de 0 a todo el ancho al pasar el cursor o enfocar, y se anima salvo con «reducir movimiento»', () => {
    expect(css).toMatch(
      /\.text\s*\{[^}]*\/ 0\s+1px[^}]*box-decoration-break:\s*clone/,
    );
    expect(css).toMatch(
      /\.button:hover \.text,\s*\.button:focus-visible \.text\s*\{[^}]*background-size:\s*100% 1px/,
    );
    expect(css).toMatch(
      /prefers-reduced-motion: no-preference\)\s*\{\s*\.text\s*\{[^}]*transition:\s*background-size/,
    );
  });
});
