import { describe, expect, it } from 'vitest';
import {
  safeAssetSrc,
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
});

describe('safeAssetSrc', () => {
  it.each([
    'assets/qr-registro.svg',
    'a.png',
    'data:image/png;base64,iVBORw0KGgo=',
    'data:image/jpeg;base64,/9j/4AAQ+SkZJRg==',
    'data:image/gif;base64,R0lGOD',
    'data:image/webp;base64,UklGRg',
    'data:image/avif;base64,AAAA',
  ])('deja pasar %s', (value) => {
    expect(safeAssetSrc(value)).toBe(value);
  });

  it.each([
    'https://x.org/a.png',
    'http://x.org/a.png',
    '//x.org/a.png',
    'javascript:alert(1)',
    'blob:https://x.org/uuid',
    'file:///etc/passwd',
    'ftp://x.org/a.png',
    '../a.png',
    'assets/../a.png',
    '/a.png',
    'assets\\a.png',
    'a.png);x:url(b',
    'a b.png',
    'a"b.png',
    "a'b.png",
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'data:image/svg+xml,<svg/>',
    'data:image/png,AAAA',
    'data:image/png;base64,AA AA',
    'data:image/png;base64,AAAA)',
    'data:image/png;base64,',
    '',
  ])('rechaza %s', (value) => {
    expect(safeAssetSrc(value)).toBeUndefined();
  });

  it('rechaza lo que no es texto y las imágenes demasiado grandes', () => {
    expect(safeAssetSrc(undefined)).toBeUndefined();
    expect(safeAssetSrc(3)).toBeUndefined();
    expect(
      safeAssetSrc(`data:image/png;base64,${'A'.repeat(3_000_000)}`),
    ).toBeUndefined();
  });
});
