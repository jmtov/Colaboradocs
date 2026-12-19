// @vitest-environment happy-dom
// Prueba de regresión: si una recarga vuelve a dispararse a sí misma en bucle, esta
// prueba NO termina (las respuestas simuladas son inmediatas y acaparan el hilo).

import {
  menuItem,
  menuTriggers,
  openMenu,
} from '@colaboradocs/review-ui/test/openMenus';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const admin = { id: 'r1', name: 'Ana', isAdmin: true, municipality: null };
const content = {
  id: 'uno',
  title: 'Título de uno',
  version: '0.1',
  updated: '2026-11-10',
  sources: [],
  sections: [
    {
      id: 'intro',
      num: '1',
      title: 'Introducción',
      status: 'borrador',
      html: '<p>Un párrafo.</p>',
    },
  ],
};
const listItem = {
  id: 'uno',
  title: 'Título de uno',
  description: null,
  version: '0.1',
  updated: '2026-11-10',
  openThreads: 0,
  comments: 0,
  approvals: 0,
  lastActivityAt: null,
};

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

// happy-dom no implementa el popover del menú: al pulsar, no pasa nada y se navega al instante.
Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

/** Pulsa «Configuración» en el menú de la cuenta (el de la home: en un documento, quien administra tiene el regreso y su menú no la trae). */
function openSettingsFromMenu(host: HTMLElement) {
  menuItem('Configuración', host)?.click();
}

/** Cuenta a qué URLs se llamó. */
function fakeApi() {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url);
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([listItem]);
      if (url === '/api/documents/uno/content') return json(content);
      if (url === '/api/admin/reviewers') return json([]);
      if (url === '/api/me/devices') {
        return json({
          devices: [
            {
              id: 'este-dispositivo',
              firstSeenAt: '2026-11-01T00:00:00Z',
              current: true,
            },
          ],
          max: 3,
        });
      }
      if (url === '/api/documents/uno/review') {
        return json({ me: admin, comments: [], approvals: [], reviewers: {} });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: admin }),
  );
  // Ya vio la guía: no queremos que se abra sola en estas pruebas.
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/d/uno');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

function mountApp() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

const goTo = (path: string) => {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

describe('Configuración', () => {
  it('«Configuración» del menú lleva a la página del perfil, no abre una hoja; «Personas» es un tab', async () => {
    fakeApi();
    goTo('/');
    const host = mountApp();
    await wait(300);

    openSettingsFromMenu(host);
    await wait(500);

    expect(window.location.pathname).toBe('/configuracion');
    expect(host.querySelector('h1')?.textContent).toBe('Configuración');
    const tabs = [...host.querySelectorAll('nav[aria-label] a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(tabs).toEqual([
      '/configuracion',
      '/configuracion/accesos',
      '/configuracion/etiquetas',
    ]);
    host
      .querySelector<HTMLAnchorElement>('a[href="/configuracion/accesos"]')
      ?.click();
    await wait(300);
    expect(window.location.pathname).toBe('/configuracion/accesos');
    expect(host.querySelector('h1')?.textContent).toBe('Configuración');
    expect(
      host.querySelector('nav [aria-current="page"]')?.textContent,
    ).toContain('Personas');
    // «← Inicio» está en la barra superior, no suelto en el contenido.
    expect(
      host.querySelector('header a[href="/"]')?.getAttribute('aria-label'),
    ).toBe('Inicio');
    expect(host.querySelector('main a[href="/"]')).toBeNull();
    expect(host.querySelector('dialog[open]')).toBeNull();
  });

  it('cambiar de sección no vuelve a armar los tabs: la misma barra sigue en pantalla (por eso se animan)', async () => {
    fakeApi();
    goTo('/configuracion');
    const host = mountApp();
    await wait(300);
    const nav = host.querySelector('nav[aria-label]');
    expect(nav).not.toBeNull();
    host
      .querySelector<HTMLAnchorElement>('a[href="/configuracion/accesos"]')
      ?.click();
    await wait(400);
    expect(window.location.pathname).toBe('/configuracion/accesos');
    expect(host.querySelector('nav[aria-label]')).toBe(nav);
    expect(
      nav?.querySelector('[aria-current="page"]')?.getAttribute('href'),
    ).toBe('/configuracion/accesos');
  });

  it('el menú ya no lleva a «Documentos» ni «Mis tareas» (están en la home) y /documentos no existe', async () => {
    fakeApi();
    const host = mountApp();
    await wait(120);
    const [trigger] = menuTriggers(host);
    if (!trigger) throw new Error('falta el menú de la sesión');
    const menu = openMenu(trigger).textContent;
    expect(menu).not.toContain('Documentos');
    expect(menu).not.toContain('Mis tareas');
    expect(menu).not.toContain('Sesión');
    goTo('/documentos');
    await wait(500);
    expect(host.querySelector('h1')?.textContent).not.toBe('Documentos');
  });

  it('entrar directo a /configuracion/accesos muestra la lista de personas', async () => {
    const calls = fakeApi();
    goTo('/configuracion/accesos');
    const host = mountApp();
    await wait(300);

    expect(host.querySelector('h1')?.textContent).toBe('Configuración');
    expect(
      host.querySelector('nav [aria-current="page"]')?.textContent,
    ).toContain('Personas');
    expect(host.textContent).toContain('Agregar persona');
    expect(calls.filter((url) => url === '/api/admin/reviewers')).toHaveLength(
      1,
    );
  });

  it('no entra en un bucle de recargas ni deja la revisión «cargando»', async () => {
    const calls = fakeApi();
    goTo('/configuracion/accesos');
    const host = mountApp();
    await wait(400);

    const lists = calls.filter((url) => url === '/api/documents').length;
    const reviews = calls.filter((url) => url.endsWith('/review')).length;
    // La página pide la lista una vez; no reinicia la revisión una y otra vez.
    expect(lists).toBeLessThanOrEqual(2);
    expect(reviews).toBeLessThanOrEqual(1);
    expect(host.textContent).not.toContain('Cargando revisión');
  });

  it('quien no es admin ve su perfil, sin tabs de accesos ni etiquetas, y no entra a esas secciones', async () => {
    fakeApi();
    localStorage.setItem(
      'review:session',
      JSON.stringify({
        token: 't',
        reviewer: { ...admin, isAdmin: false },
      }),
    );
    goTo('/configuracion');
    const host = mountApp();
    await wait(300);
    expect(host.querySelector('h1')?.textContent).toBe('Configuración');
    expect(host.querySelector('a[href="/configuracion/accesos"]')).toBeNull();
    expect(host.querySelector('a[href="/configuracion/etiquetas"]')).toBeNull();

    for (const path of ['/configuracion/accesos', '/configuracion/etiquetas']) {
      goTo(path);
      await wait(300);
      expect(host.textContent).toContain('Solo para administradores');
      expect(host.textContent).not.toContain('Agregar persona');
    }
  });
});
