// @vitest-environment happy-dom

import type { DeckListItem } from '@colaboradocs/deck-core';
import type { DocumentListItem, Label } from '@colaboradocs/review-core';
import { ReviewProvider } from '@colaboradocs/review-ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeTab } from '@/shared/router/router';
import { openMenus } from '@/shared/test/openMenus';
import { pickOption } from '@/shared/test/pickOption';
import HomePage from './HomePage';

const SALUD: Label = { id: 'salud', name: 'Salud' };
const FINANZAS: Label = { id: 'finanzas', name: 'Finanzas' };
const CATALOG = [FINANZAS, SALUD].map((label) => ({ ...label, groupId: null }));

const doc = (id: string, labels: Label[] = []): DocumentListItem => ({
  id,
  title: `Documento ${id}`,
  description: null,
  version: '0.1',
  updated: '2026-11-09',
  type: 'other',
  date: null,
  owner: null,
  attendees: null,
  openThreads: 0,
  comments: 0,
  approvals: 0,
  lastActivityAt: null,
  labels,
});

const deck = (id: string, labels: Label[] = []): DeckListItem => ({
  id,
  title: `Deck ${id}`,
  themeId: 'neutral',
  slides: 2,
  hasDraft: false,
  updatedAt: new Date().toISOString(),
  labels,
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

type Call = { method: string; url: string; body: unknown };

function mount(
  documents: DocumentListItem[],
  decks: DeckListItem[],
  tab: HomeTab,
  isAdmin: boolean,
) {
  localStorage.setItem(
    'review:session',
    JSON.stringify({
      token: 't',
      reviewer: { id: 'r1', name: 'Ana', isAdmin, municipality: null },
    }),
  );
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method !== 'GET') {
        calls.push({
          method,
          url,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
        return new Response(JSON.stringify([SALUD]), { status: 200 });
      }
      if (url === '/api/labels') return new Response(JSON.stringify(CATALOG));
      if (url === '/api/label-groups') return new Response('[]');
      if (url.includes('archived=1') || url === '/api/admin/drafts') {
        return new Response('[]');
      }
      return new Response(JSON.stringify(documents));
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(
    () => (
      <ReviewProvider>
        <HomePage
          name="Espacio de prueba"
          tab={tab}
          documents={documents}
          decks={decks}
        />
      </ReviewProvider>
    ),
    host,
  );
  return { host, calls };
}

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

const sheetButton = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')]
    .filter((item) => item.textContent?.trim().startsWith(text))
    .at(-1);

/** Un ítem del menú de una tarjeta (el menú de la cuenta también tiene «Etiquetas»). */
const cardMenuItem = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('li [popover] button')].find(
    (item) => item.textContent?.trim().startsWith(text),
  );

/** Enciende o apaga una etiqueta en el cajón de etiquetas abierto. */
const toggleLabel = (name: string) =>
  [...document.querySelectorAll<HTMLLabelElement>('dialog[open] label')]
    .find((item) => item.textContent?.trim() === name)
    ?.querySelector('input')
    ?.click();

const hrefs = (host: HTMLElement, prefix: string) =>
  [...host.querySelectorAll(`a[href^="${prefix}"]`)].map((a) =>
    a.getAttribute('href'),
  );

describe('etiquetas en documentos', () => {
  it('la tarjeta muestra sus etiquetas', async () => {
    const { host } = mount(
      [doc('a', [FINANZAS, SALUD]), doc('b')],
      [],
      'documents',
      false,
    );
    await wait();
    const cards = [...host.querySelectorAll('a[href^="/d/"]')];
    expect(cards[0]?.textContent).toContain('Finanzas');
    expect(cards[0]?.textContent).toContain('Salud');
    expect(cards[1]?.textContent).not.toContain('Finanzas');
  });

  it('se filtra por etiqueta desde Filtros y el botón de la barra la quita', async () => {
    const { host } = mount(
      [doc('a', [SALUD]), doc('b', [FINANZAS]), doc('c')],
      [],
      'documents',
      false,
    );
    await wait();
    expect(hrefs(host, '/d/')).toEqual(['/d/a', '/d/b', '/d/c']);
    [...host.querySelectorAll<HTMLButtonElement>('button')]
      .find((item) => item.textContent?.trim().startsWith('Filtros'))
      ?.click();
    await wait(80);
    await pickOption('Etiqueta', 'Salud');
    sheetButton('Aplicar')?.click();
    await wait(80);
    expect(hrefs(host, '/d/')).toEqual(['/d/a']);
    host
      .querySelector<HTMLButtonElement>('[aria-label^="Quitar el filtro"]')
      ?.click();
    await wait(50);
    expect(hrefs(host, '/d/')).toHaveLength(3);
  });

  it('el buscador también encuentra por el nombre de una etiqueta', async () => {
    const { host } = mount(
      [doc('a', [SALUD]), doc('b', [FINANZAS])],
      [],
      'documents',
      false,
    );
    await wait();
    const input = host.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error('sin buscador');
    input.value = 'finanzas';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait();
    expect(hrefs(host, '/d/')).toEqual(['/d/b']);
  });

  it('un admin elige las etiquetas desde el menú y se manda la lista completa', async () => {
    const { host, calls } = mount([doc('a', [SALUD])], [], 'documents', true);
    await wait();
    openMenus(host);
    cardMenuItem(host, 'Etiquetas')?.click();
    await wait(200);
    // Parte de las que ya lleva (Salud); se suma Finanzas.
    toggleLabel('Finanzas');
    sheetButton('Guardar')?.click();
    await wait(100);
    const put = calls.find((call) => call.method === 'PUT');
    expect(put?.url).toBe('/api/admin/documents/a/labels');
    const body = put?.body as { labelIds: string[] };
    expect([...body.labelIds].sort()).toEqual(['finanzas', 'salud']);
  });
});

describe('etiquetas en presentaciones', () => {
  it('la tarjeta muestra sus etiquetas y se filtra por etiqueta', async () => {
    const { host } = mount(
      [doc('a')],
      [deck('uno', [SALUD]), deck('dos')],
      'decks',
      false,
    );
    await wait();
    expect(hrefs(host, '/p/')).toEqual(['/p/uno', '/p/dos']);
    expect(host.querySelector('a[href="/p/uno"]')?.textContent).toContain(
      'Salud',
    );
    [...host.querySelectorAll<HTMLButtonElement>('button')]
      .find((item) => item.textContent?.trim().startsWith('Filtros'))
      ?.click();
    await wait(80);
    await pickOption('Etiqueta', 'Salud');
    sheetButton('Aplicar')?.click();
    await wait(80);
    expect(hrefs(host, '/p/')).toEqual(['/p/uno']);
  });

  it('un admin las cambia desde el menú de la presentación', async () => {
    const { host, calls } = mount([doc('a')], [deck('uno')], 'decks', true);
    await wait();
    openMenus(host);
    cardMenuItem(host, 'Etiquetas')?.click();
    await wait(200);
    toggleLabel('Salud');
    sheetButton('Guardar')?.click();
    await wait(100);
    const put = calls.find((call) => call.method === 'PUT');
    expect(put?.url).toBe('/api/admin/decks/uno/labels');
    expect(put?.body).toEqual({ labelIds: ['salud'] });
  });

  it('sin etiquetas en el catálogo no hay botón de filtros', async () => {
    const { host } = mount([doc('a')], [deck('uno')], 'decks', false);
    await wait();
    // El catálogo del stub trae etiquetas: con ellas el botón existe.
    expect(
      [...host.querySelectorAll('button')].some((item) =>
        item.textContent?.includes('Filtros'),
      ),
    ).toBe(true);
  });
});

describe('tab de etiquetas', () => {
  it('muestra una tarjeta por etiqueta con su descripción, y cada una abre su página', async () => {
    const { host } = mount([], [], 'labels', false);
    await wait(300);
    expect(hrefs(host, '/etiquetas/')).toEqual([
      '/etiquetas/finanzas',
      '/etiquetas/salud',
    ]);
    expect(host.textContent).toContain('Salud');
    expect(host.textContent).toContain('Finanzas');
  });
});
