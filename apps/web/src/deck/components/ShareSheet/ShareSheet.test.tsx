// @vitest-environment happy-dom

import { defaultSlide } from '@colaboradocs/deck-core';
import {
  menuItems,
  menuTriggers,
  openMenu,
} from '@colaboradocs/review-ui/test/openMenus';
import { BUILTIN_THEMES } from '@colaboradocs/themes';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';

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
const wait = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];
type Call = { method: string; url: string; body: unknown };

function fakeApi() {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      const method = init?.method ?? 'GET';
      if (method !== 'GET') {
        calls.push({
          method,
          url,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
      }
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/decks/charla') return json({ deck, theme, files: [] });
      if (url === '/api/shares/deck/charla' && method === 'GET') {
        return json([
          {
            id: 'l1',
            createdAt: '2027-01-01T10:00:00.000Z',
            expiresAt: '2027-01-31T10:00:00.000Z',
            createdByName: 'Ana',
          },
        ]);
      }
      if (url === '/api/shares/deck/charla' && method === 'POST') {
        return json(
          {
            id: 'l2',
            token: 'tokennuevo',
            expiresAt: '2027-02-01T00:00:00.000Z',
          },
          201,
        );
      }
      if (url.includes('/files/')) return new Response('x');
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount(reviewer: Record<string, unknown>) {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer }),
  );
  window.history.replaceState(null, '', '/p/charla');
  window.dispatchEvent(new PopStateEvent('popstate'));
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

const shareItem = (host: HTMLElement) => {
  const trigger = menuTriggers(host).find(
    (item) =>
      item.getAttribute('aria-label') === 'Más opciones de la presentación',
  );
  return trigger
    ? menuItems(openMenu(trigger)).find((item) =>
        item.textContent?.includes('Compartir con enlace'),
      )
    : undefined;
};

beforeEach(() => {
  window.scrollTo = () => {};
  Object.assign(HTMLElement.prototype, {
    togglePopover() {},
    showPopover() {},
    hidePopover() {},
  });
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

const admin = { id: 'r1', name: 'Ana', isAdmin: true, municipality: null };

describe('compartir una presentación con un enlace', () => {
  it('quien edita ve la opción; el agente y quien no edita, no', async () => {
    fakeApi();
    const adminHost = mount(admin);
    await wait();
    expect(shareItem(adminHost)).toBeDefined();
    for (const dispose of disposers.splice(0)) dispose();
    document.body.innerHTML = '';

    const agentHost = mount({ ...admin, isAdmin: false, isAgent: true });
    await wait();
    expect(shareItem(agentHost)).toBeUndefined();
  });

  it('muestra los enlaces vigentes y crea uno de 30 días, que se ve completo una vez', async () => {
    const calls = fakeApi();
    const host = mount(admin);
    await wait();
    shareItem(host)?.click();
    await wait();
    expect(document.body.textContent).toContain('Nuevo enlace');
    expect(document.body.textContent).toContain('Creado por Ana');
    [...document.querySelectorAll('button')]
      .find((item) => item.textContent?.includes('Crear enlace'))
      ?.click();
    await wait();
    expect(calls).toContainEqual({
      method: 'POST',
      url: '/api/shares/deck/charla',
      body: { days: 30 },
    });
    const field = [...document.querySelectorAll('input')].find((item) =>
      item.value.includes('/compartido#tokennuevo'),
    );
    expect(field?.readOnly).toBe(true);
  });
});
