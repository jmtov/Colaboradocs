import type { Deck, Theme } from '@colaboradocs/deck-core';
import { describe, expect, it } from 'vitest';
import { buildDeckMarkup } from './deck.utils';

const theme: Theme = {
  id: 'demo',
  name: 'Demo',
  baseMode: 'light',
  colors: {
    light: {
      bg: '#fff',
      ink: '#000',
      accent: '#000',
      accentSurface: '#f80',
      onAccent: '#000',
    },
    dark: {
      bg: '#000',
      ink: '#fff',
      accent: '#fff',
      accentSurface: '#f80',
      onAccent: '#000',
    },
  },
  categories: [],
  tokens: {},
  fonts: [{ family: 'Demo', weight: 400, file: 'demo.woff2' }],
};

// Un deck a medias: la categoría no existe en el tema (el editor igual lo dibuja).
const half: Deck = {
  version: 1,
  id: 'd',
  title: 'D',
  lang: 'es',
  theme: 'demo',
  slides: [{ kind: 'content', category: 3, body: [] }],
};

describe('buildDeckMarkup', () => {
  const loaded = {
    fonts: { 'demo.woff2': 'data:font/woff2;base64,AAA' },
    files: {},
  };
  const { html, config } = buildDeckMarkup(half, theme, loaded, {
    preview: true,
  });

  it('dibuja un deck con problemas de validación', () => {
    expect(html).toContain('<section');
  });

  it('incrusta las fuentes ya bajadas', () => {
    expect(html).toContain('url("data:font/woff2;base64,AAA")');
  });

  it('lleva el CSS y la raíz juntos, sin documento ni script', () => {
    expect(html).toContain('<style>');
    expect(html).toContain('class="deck-root"');
    expect(html).not.toMatch(/<html|<body|<script/);
  });

  it('activa la vista previa en la raíz y en el motor', () => {
    expect(html).toContain('class="deck-root" tabindex="0" data-preview');
    expect(config.preview).toBe(true);
  });

  it('fuera de la vista previa no marca la raíz', () => {
    const plain = buildDeckMarkup(half, theme, loaded);
    expect(plain.html).toContain('class="deck-root" tabindex="0">');
    expect(plain.config.preview).toBeUndefined();
  });
});
