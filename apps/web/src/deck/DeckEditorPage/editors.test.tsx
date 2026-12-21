// @vitest-environment happy-dom

import { defaultSlide } from '@colaboradocs/deck-core';
import { BUILTIN_THEMES } from '@colaboradocs/themes';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import { deckStore } from './features/deck/deck.store';

const person = { id: 'r2', name: 'Luis', isAdmin: false, municipality: null };
const wait = (ms = 200) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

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

let sent: unknown[] = [];

function fakeApi(canEdit: boolean) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/decks/charla') {
        return json({ deck, theme, files: [], revision: 7 });
      }
      if (url === '/api/decks/charla/access') {
        return json({
          canEdit,
          canManage: false,
          createdBy: null,
          createdAt: null,
          updatedBy: null,
          updatedAt: null,
          editors: { people: [], labelIds: [] },
        });
      }
      if (url === '/api/themes') return json([theme]);
      if (url === '/api/admin/decks/charla/draft') {
        if (init?.method !== 'PUT') return json({ error: 'not_found' }, 404);
        sent.push(JSON.parse(String(init.body)));
        return json({ revision: 7 + sent.length });
      }
      if (url.includes('/files/')) return new Response('x');
      return json({ error: 'not_found' }, 404);
    }),
  );
}

function go(path: string) {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

async function open(path: string) {
  go(path);
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  await wait();
  return host;
}

beforeEach(() => {
  sent = [];
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: person }),
  );
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  go('/');
  vi.unstubAllGlobals();
});

describe('presentaciones: quién puede editar', () => {
  it('quien la edita, sin ser admin, ve «Editar» en la presentación', async () => {
    fakeApi(true);
    const host = await open('/p/charla');
    expect(host.textContent).toContain('Editar');
  });

  it('quien no la edita no ve «Editar» y el editor se lo dice', async () => {
    fakeApi(false);
    const viewer = await open('/p/charla');
    expect(viewer.textContent).not.toContain('Editar');
    go('/p/charla/editar');
    await wait();
    expect(document.body.textContent).toContain(
      'No puedes editar esta presentación',
    );
  });

  it('cada guardado manda la revisión que devolvió el anterior', async () => {
    fakeApi(true);
    await open('/p/charla/editar');
    deckStore.set(['title'], 'Uno');
    await wait(1100);
    deckStore.set(['title'], 'Dos');
    await wait(1100);
    expect(sent).toMatchObject([
      { expectedRevision: 7 },
      { expectedRevision: 8 },
    ]);
  });
});
