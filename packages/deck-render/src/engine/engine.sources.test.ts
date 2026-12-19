import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('el motor no toca nada global', () => {
  const dir = new URL('.', import.meta.url);
  const sources = readdirSync(dir).filter(
    (f) =>
      f.endsWith('.ts') &&
      !f.includes('.test.') &&
      !f.includes('.generated.') &&
      f !== 'standalone.entry.ts',
  );

  it('hay fuentes que revisar', () => {
    expect(sources).toContain('engine.ts');
    expect(sources.length).toBeGreaterThan(4);
  });

  it.each(sources)(
    '%s: sin URL, mensajes, ni escuchas en document/window',
    (file) => {
      const code = readFileSync(new URL(file, dir), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      expect(code).not.toMatch(/\bhistory\b|location\.|postMessage|\.hash\b/);
      expect(code).not.toMatch(
        /\b(document|window)\.(addEventListener|body|documentElement|parent)\b/,
      );
      expect(code).not.toMatch(/\bdocument\.(getElementById|querySelector)/);
      expect(code).not.toMatch(/(?<![.\w])localStorage\b/);
    },
  );
});
