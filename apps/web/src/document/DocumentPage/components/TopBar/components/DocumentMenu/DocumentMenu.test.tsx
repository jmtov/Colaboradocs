// @vitest-environment happy-dom

import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  itemLabel,
  menuItem,
  menuItems,
  menuTriggers,
  openMenu,
} from '@/shared/test/openMenus';
import DocumentMenu from './DocumentMenu';

const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

type Options = { withAccount?: boolean; unread?: number; onPrint?: () => void };

function mount({ withAccount = false, unread = 0, onPrint }: Options = {}) {
  const reviewer = {
    id: 'r1',
    name: 'Ana',
    isAdmin: false,
    municipality: null,
  };
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const json = (body: unknown) => new Response(JSON.stringify(body));
      if (url === '/api/notifications') {
        return json({ tasks: [], unread, changes: [], threads: [] });
      }
      if (url === '/api/documents/mi-doc/review') {
        return json({
          me: reviewer,
          comments: [],
          approvals: [],
          reviewers: {},
        });
      }
      return json([]);
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider documentId="mi-doc">
            <DocumentMenu
              documentId="mi-doc"
              documentTitle="Documento de prueba"
              withAccount={withAccount}
              onPrint={onPrint ?? (() => {})}
            />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host;
}

const labels = (host: HTMLElement) => {
  const [trigger] = menuTriggers(host);
  if (!trigger) throw new Error('falta el botón «⋯»');
  return menuItems(openMenu(trigger)).map(itemLabel);
};

const dot = (host: HTMLElement) =>
  host.querySelector('[data-part="attention-dot"] > [aria-hidden="true"]');

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('DocumentMenu', () => {
  it('el botón se llama «Más opciones del documento»', async () => {
    const host = mount();
    await wait();
    expect(menuTriggers(host)[0]?.getAttribute('aria-label')).toBe(
      'Más opciones del documento',
    );
  });

  it('con regreso: notificaciones, cómo revisar, sin conexión e imprimir; sin cuenta', async () => {
    const host = mount({ withAccount: false });
    await wait();
    expect(labels(host)).toEqual([
      'Notificaciones',
      'Cómo revisar',
      'Disponible sin conexión',
      'Imprimir',
    ]);
  });

  it('sin regreso (`withAccount`): suma Configuración y Salir al final', async () => {
    const host = mount({ withAccount: true });
    await wait();
    expect(labels(host)).toEqual([
      'Notificaciones',
      'Cómo revisar',
      'Disponible sin conexión',
      'Imprimir',
      'Configuración',
      'Salir',
    ]);
  });

  it('«Imprimir» llama a onPrint', async () => {
    const onPrint = vi.fn();
    const host = mount({ onPrint });
    await wait();
    menuItem('Imprimir', host)?.click();
    expect(onPrint).toHaveBeenCalledOnce();
  });

  it('«Configuración» lleva a la configuración del perfil', async () => {
    const host = mount({ withAccount: true });
    await wait();
    menuItem('Configuración', host)?.click();
    expect(window.location.pathname).toBe('/configuracion');
  });

  it('«Salir» cierra la sesión', async () => {
    const host = mount({ withAccount: true });
    await wait();
    expect(localStorage.getItem('review:session')).not.toBeNull();
    menuItem('Salir', host)?.click();
    await wait();
    expect(localStorage.getItem('review:session')).toBeNull();
  });

  it('«Notificaciones» abre su hoja', async () => {
    const host = mount();
    await wait();
    expect(document.querySelector('dialog[open]')).toBeNull();
    menuItem('Notificaciones', host)?.click();
    await wait(300);
    expect(document.querySelector('dialog[open]')).not.toBeNull();
  });

  it('sin notificaciones sin leer no hay punto ni descripción', async () => {
    const host = mount({ unread: 0 });
    await wait();
    expect(dot(host)).toBeNull();
    const item = menuItem('Notificaciones', host);
    expect(item?.textContent).not.toContain('sin leer');
  });

  it('con notificaciones sin leer, el punto avisa y la opción dice cuántas', async () => {
    const host = mount({ unread: 3 });
    await wait();
    expect(dot(host)).not.toBeNull();
    expect(menuItem('Notificaciones', host)?.textContent).toContain(
      '3 sin leer',
    );
  });
});
