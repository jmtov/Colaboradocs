import { describe, expect, it } from 'vitest';
import {
  safeCssUrl,
  safeCssValue,
  safeFileName,
  safeFontFamily,
  safeIdent,
  safeRelativePath,
} from './css.utils';

describe('safeCssValue', () => {
  it.each([
    '#fff',
    'rgb(0 0 0 / 50%)',
    'hsl(10, 20%, 30%)',
    'clamp(2.8rem, min(7.6vw, 14vh), 8rem)',
    'calc(var(--small) * .85)',
    'color-mix(in srgb, var(--ink) 62%, var(--bg))',
    '"Geist", -apple-system, sans-serif',
    '1000 / 1063',
  ])('deja pasar %s', (value) => {
    expect(safeCssValue(value)).toBe(value);
  });

  it.each([
    ';position:fixed;inset:0',
    'red}body{x:1',
    '</style><script>alert(1)</script>',
    'a\\;b',
    '/* x */',
    'a\nb',
    'url(https://x/y)',
    'URL (x)',
    '@import "x"',
    '"abierta',
    'a)',
    '(a',
    '',
    undefined,
    {},
  ])('rechaza %j', (value) => {
    expect(safeCssValue(value)).toBeUndefined();
  });
});

describe('saneo de nombres y direcciones', () => {
  it('safeIdent', () => {
    expect(safeIdent('tone-accent_2')).toBe('tone-accent_2');
    expect(safeIdent('a b')).toBeUndefined();
    expect(safeIdent('a"b')).toBeUndefined();
  });
  it('safeFontFamily, safeFileName y safeRelativePath', () => {
    expect(safeFontFamily('Open Sans')).toBe('Open Sans');
    expect(safeFontFamily('a";}')).toBeUndefined();
    expect(safeFileName('geist-400.woff2')).toBe('geist-400.woff2');
    expect(safeFileName('../x')).toBeUndefined();
    expect(safeFileName('a/b')).toBeUndefined();
    expect(safeRelativePath('assets/fonts')).toBe('assets/fonts');
    expect(safeRelativePath('../fonts')).toBeUndefined();
    expect(safeRelativePath('a"b')).toBeUndefined();
  });
  it('safeCssUrl no decide esquemas, solo que no cierre el url()', () => {
    expect(safeCssUrl('assets/a.png')).toBe('assets/a.png');
    expect(safeCssUrl('https://x.org/a.png?b=1')).toBe(
      'https://x.org/a.png?b=1',
    );
    expect(safeCssUrl('a.png);x:url(b')).toBeUndefined();
    expect(safeCssUrl('a b')).toBeUndefined();
  });
});
