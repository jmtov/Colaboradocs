// @vitest-environment happy-dom

import { defaultSlide } from '@colaboradocs/deck-core';
import { BUILTIN_THEMES } from '@colaboradocs/themes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sharedToken } from '../shared.utils';

const theme = BUILTIN_THEMES[0];
if (!theme) throw new Error('falta el tema neutro');
const deck = {
  version: 1,
  id: 'charla',
  title: 'Mi charla',
  lang: 'es',
  theme: theme.id,
  slides: [defaultSlide('cover')],
};
const TOKEN = 'a'.repeat(43);
const wait = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeApi(alive: boolean) {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      urls.push(url);
      if (!alive) return new Response('{"error":"not_found"}', { status: 404 });
      if (url.includes('/files/')) return new Response('x');
      return new Response(
        JSON.stringify({ kind: 'deck', content: { deck, theme, files: [] } }),
      );
    }),
  );
  return urls;
}

async function openShared(hash: string) {
  window.history.replaceState(null, '', `/compartido#${hash}`);
  document.body.innerHTML = '<div id="root"></div>';
  vi.resetModules();
  await import('../../main');
  await wait();
  return document.getElementById('root') as HTMLElement;
}

beforeEach(() => {
  window.scrollTo = () => {};
});

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('sharedToken', () => {
  it('solo `/compartido` trae token, y va tras el #', () => {
    expect(sharedToken('/compartido', '#abc')).toBe('abc');
    expect(sharedToken('/compartido/', '#abc')).toBe('abc');
    expect(sharedToken('/compartido', '')).toBe('');
    expect(sharedToken('/p/charla', '#abc')).toBeUndefined();
    expect(sharedToken('/compartido/otra', '#abc')).toBeUndefined();
  });
});

describe('presentación abierta con un enlace (sin sesión)', () => {
  it('se dibuja sin la app: ni volver, ni editar, ni barras de aviso', async () => {
    const urls = fakeApi(true);
    const root = await openShared(TOKEN);
    expect(root.textContent).toContain('Título de la slide');
    expect(root.textContent).not.toContain('Editar');
    expect(
      root.querySelector('a[aria-label="Volver a las presentaciones"]'),
    ).toBeNull();
    expect(root.querySelector('[role="status"]')).toBeNull();
    expect(urls[0]).toBe(`/api/public/share/${TOKEN}`);
  });

  it('un enlace que ya no sirve lo dice, sin explicar por qué', async () => {
    fakeApi(false);
    const root = await openShared(TOKEN);
    expect(root.textContent).toContain('Este enlace ya no sirve');
    expect(root.querySelector('.deck-root')).toBeNull();
  });
});
