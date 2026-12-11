// @vitest-environment happy-dom

import type { DeckListItem } from '@colaboradocs/deck-core';
import type {
  CatalogLabel,
  DocumentListItem,
  Pin,
} from '@colaboradocs/review-core';
import { ReviewProvider } from '@colaboradocs/review-ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openMenus } from '@/shared/test/openMenus';
import HomePage from '../../HomePage';

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

const DOC = (id: string): DocumentListItem => ({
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
  labels: [],
});

const DECK: DeckListItem = {
  id: 'charla',
  title: 'Charla de prueba',
  description: null,
  slides: 3,
  updatedAt: '2026-11-09T10:00:00.000Z',
  labels: [],
} as unknown as DeckListItem;

const LABEL: CatalogLabel = {
  id: 'l1',
  name: 'Salud',
  groupId: null,
  description: 'Lo de salud',
  icon: null,
  color: null,
};

/** El servidor de mentira: guarda los fijados y los devuelve como el de verdad (el más reciente primero). */
function fakeApi(initial: Pin[] = []) {
  let pins = [...initial];
  const calls: { method: string; url: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200 });
      if (url.startsWith('/api/pins')) {
        if (method !== 'GET') {
          calls.push({ method, url });
          const [, , , kind, id] = url.split('/');
          const pin = { kind, id: decodeURIComponent(id ?? '') } as Pin;
          pins = pins.filter((p) => !(p.kind === pin.kind && p.id === pin.id));
          if (method === 'PUT') pins = [pin, ...pins];
        }
        return json(pins);
      }
      if (url === '/api/labels') return json([LABEL]);
      return json([]);
    }),
  );
  return calls;
}

function mount() {
  localStorage.setItem(
    'review:session',
    JSON.stringify({
      token: 't',
      reviewer: { id: 'r1', name: 'Ana', isAdmin: false, municipality: null },
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(
    () => (
      <ReviewProvider>
        <HomePage
          name="Espacio"
          tab="documents"
          documents={[DOC('a'), DOC('b')]}
          decks={[DECK]}
        />
      </ReviewProvider>
    ),
    host,
  );
  return host;
}

// happy-dom no tiene popovers: el menú se cierra con un `hidePopover` que aquí no hace nada.
HTMLElement.prototype.hidePopover = () => {};

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** La sección «Fijados» de la home (bajo el título); null si no se ve. */
const pinned = (host: HTMLElement) =>
  host.querySelector<HTMLElement>('section[aria-labelledby="home-pinned"]');

describe('Fijados', () => {
  it('muestra bajo el título lo fijado en su orden, con las tarjetas de siempre, y se salta lo que ya no existe', async () => {
    fakeApi([
      { kind: 'label', id: 'l1' },
      { kind: 'document', id: 'borrado' },
      { kind: 'deck', id: 'charla' },
      { kind: 'document', id: 'a' },
    ]);
    const host = mount();
    await wait(200);
    const section = pinned(host);
    expect(section).not.toBeNull();
    const hrefs = [...(section?.querySelectorAll('li > a') ?? [])].map((link) =>
      link.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/etiquetas/l1', '/p/charla', '/d/a']);
    expect(section?.textContent).toContain('Salud');
    expect(section?.textContent).toContain('Charla de prueba');
    expect(section?.textContent).not.toContain('Documento b');
    // Va sobre los tabs, no es un tab.
    expect(host.querySelector('a[href="/fijados"]')).toBeNull();
  });

  it('sin nada fijado no se ve la sección', async () => {
    fakeApi();
    const host = mount();
    await wait(200);
    expect(pinned(host)).toBeNull();
  });

  it('«Fijar» en el menú de la tarjeta guarda el fijado y el menú pasa a «Quitar de fijados»', async () => {
    const calls = fakeApi();
    const host = mount();
    await wait(200);
    openMenus(host);
    const pinButton = () =>
      [...host.querySelectorAll<HTMLButtonElement>('li [popover] button')].find(
        (button) => button.textContent?.trim() === 'Fijar',
      );
    pinButton()?.click();
    await wait(200);
    expect(calls).toEqual([{ method: 'PUT', url: '/api/pins/document/a' }]);
    openMenus(host);
    const labels = [
      ...host.querySelectorAll<HTMLButtonElement>('li [popover] button'),
    ].map((button) => button.textContent?.trim());
    expect(labels).toContain('Quitar de fijados');
    // Y al revés: «Quitar de fijados» lo quita.
    [...host.querySelectorAll<HTMLButtonElement>('li [popover] button')]
      .find((button) => button.textContent?.trim() === 'Quitar de fijados')
      ?.click();
    await wait(200);
    expect(calls.at(-1)).toEqual({
      method: 'DELETE',
      url: '/api/pins/document/a',
    });
  });
});
