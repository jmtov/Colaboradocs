import { neutralTheme } from '@colaboradocs/themes';
import { describe, expect, it } from 'vitest';
import { inlineFiles, themeFontFiles } from './deck.utils';

describe('themeFontFiles', () => {
  it('lista las fuentes del tema sin repetir', () => {
    expect(themeFontFiles(neutralTheme)).toEqual([
      'geist-400.woff2',
      'geist-500.woff2',
      'geist-600.woff2',
    ]);
  });
});

describe('inlineFiles', () => {
  const html =
    '<style>@font-face{src:url("fonts/geist-400.woff2")}.x{--src:url(assets/fondo.webp)}</style><img src="assets/qr.svg">';

  it('incrusta fuentes y archivos del deck como data URIs', () => {
    const out = inlineFiles(html, {
      fonts: { 'geist-400.woff2': 'data:font/woff2;base64,AAA' },
      files: { 'qr.svg': 'data:image/svg+xml;base64,BBB' },
    });
    expect(out).toContain('url("data:font/woff2;base64,AAA")');
    expect(out).toContain('src="data:image/svg+xml;base64,BBB"');
    expect(out).not.toContain('"assets/qr.svg"');
  });

  it('incrusta también el archivo de una capa de fondo (variable CSS)', () => {
    const out = inlineFiles(html, {
      fonts: {},
      files: { 'fondo.webp': 'data:image/webp;base64,CCC' },
    });
    expect(out).toContain('--src:url(data:image/webp;base64,CCC)');
    expect(out).not.toContain('url(assets/fondo.webp)');
  });

  it('lo que no se bajó queda con su ruta (no rompe)', () => {
    const out = inlineFiles(html, { fonts: {}, files: {} });
    expect(out).toContain('"assets/qr.svg"');
    expect(out).toContain('url("fonts/geist-400.woff2")');
  });
});
