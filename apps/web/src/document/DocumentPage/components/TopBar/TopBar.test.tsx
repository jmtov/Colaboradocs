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
import TopBar from './TopBar';

const disposers: (() => void)[] = [];
const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

type Access = { canEdit: boolean; canManage: boolean };

function mount(
  isAdmin: boolean,
  access?: Access,
  handlers: { onPrint?: () => void } = {},
) {
  const reviewer = { id: 'r1', name: 'Ana', isAdmin, municipality: null };
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/documents/mi-doc/access') {
        return access
          ? new Response(
              JSON.stringify({
                ...access,
                createdBy: { id: 'r1', name: 'Ana' },
                editors: { people: [], labelIds: [] },
              }),
            )
          : new Response('{"error":"not_found"}', { status: 404 });
      }
      const body =
        url === '/api/documents/mi-doc/review'
          ? { me: reviewer, comments: [], approvals: [], reviewers: {} }
          : [];
      return new Response(JSON.stringify(body));
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider documentId="mi-doc">
            <TopBar
              documentId="mi-doc"
              documentTitle="Documento de prueba"
              documentName="Doc"
              currentLabel="Inicio"
              currentHeading=""
              onOpenContents={() => {}}
              onPrint={handlers.onPrint ?? (() => {})}
              onCall={() => {}}
            />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host;
}

const editItem = (host: HTMLElement) =>
  host.querySelector<HTMLElement>('a[title="Editar el documento"]');

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('TopBar', () => {
  it('un admin ve «Editar» en la barra y va al editor del documento', async () => {
    const host = mount(true);
    await wait();
    editItem(host)?.click();
    expect(window.location.pathname).toBe('/d/mi-doc/editar');
  });

  it('Imprimir y la descarga están en el menú «⋯» del documento, no sueltos en la barra; Llamada está fuera por ahora', async () => {
    const host = mount(true);
    await wait();
    expect(host.querySelector('button[aria-label="Llamada"]')).toBeNull();
    expect(host.querySelector('button[aria-label="Imprimir"]')).toBeNull();
    const [trigger] = menuTriggers(host);
    if (!trigger) throw new Error('falta el menú del documento');
    expect(trigger.getAttribute('aria-label')).toBe(
      'Más opciones del documento',
    );
    const labels = menuItems(openMenu(trigger)).map(itemLabel);
    expect(labels).toEqual([
      'Notificaciones',
      'Cómo revisar',
      'Disponible sin conexión',
      'Imprimir',
    ]);
  });

  it('«Imprimir» del menú llama a onPrint', async () => {
    const onPrint = vi.fn();
    const host = mount(true, undefined, { onPrint });
    await wait();
    menuItem('Imprimir', host)?.click();
    expect(onPrint).toHaveBeenCalledOnce();
  });

  it('la opción de sin conexión descarga el documento y cambia a «Quitar de sin conexión»; otra vez lo quita', async () => {
    const host = mount(true);
    await wait();
    menuItem('Disponible sin conexión', host)?.click();
    await wait(300);
    expect(menuItem('Quitar de sin conexión', host)).toBeDefined();
    menuItem('Quitar de sin conexión', host)?.click();
    await wait(300);
    expect(menuItem('Disponible sin conexión', host)).toBeDefined();
  });

  it('un admin tiene el regreso: su menú no trae Configuración ni Salir', async () => {
    const host = mount(true);
    await wait();
    const [trigger] = menuTriggers(host);
    if (!trigger) throw new Error('falta el menú del documento');
    const text = openMenu(trigger).textContent;
    for (const gone of ['Configuración', 'Salir', 'Llamada', 'Editar', 'Tema'])
      expect(text).not.toContain(gone);
  });

  it('sin regreso (un solo documento) el menú suma Configuración y Salir, que no tienen otra vía', async () => {
    const host = mount(false);
    await wait();
    const [trigger] = menuTriggers(host);
    if (!trigger) throw new Error('falta el menú del documento');
    const labels = menuItems(openMenu(trigger)).map(itemLabel);
    expect(labels.slice(-2)).toEqual(['Configuración', 'Salir']);
  });

  it('quien no es admin no lo ve', async () => {
    const host = mount(false);
    await wait();
    expect(editItem(host)).toBeNull();
  });

  it('quien puede editar el documento sin ser admin ve «Editar»; sin poder, no', async () => {
    let host = mount(false, { canEdit: true, canManage: false });
    await wait();
    expect(editItem(host)).not.toBeNull();
    for (const dispose of disposers.splice(0)) dispose();
    document.body.innerHTML = '';
    host = mount(false, { canEdit: false, canManage: false });
    await wait();
    expect(editItem(host)).toBeNull();
  });

  it('un admin siempre ve el regreso, y va a la home', async () => {
    const host = mount(true);
    await wait();
    const back = host.querySelector('a[aria-label="Volver a los documentos"]');
    expect(back?.getAttribute('href')).toBe('/');
  });

  it('quien no es admin y tiene un solo documento no ve el regreso', async () => {
    const host = mount(false);
    await wait();
    expect(
      host.querySelector('a[aria-label="Volver a los documentos"]'),
    ).toBeNull();
  });
});
