// @vitest-environment happy-dom

import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { menuTriggers, openMenu } from '@/shared/test/openMenus';
import TopBar from './TopBar';

const disposers: (() => void)[] = [];
const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

type Access = { canEdit: boolean; canManage: boolean };

function mount(isAdmin: boolean, access?: Access) {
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
              onPrint={() => {}}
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

  it('Imprimir va en la barra; Llamada está fuera por ahora', async () => {
    const host = mount(true);
    await wait();
    expect(host.querySelector('button[aria-label="Llamada"]')).toBeNull();
    expect(host.querySelector('button[aria-label="Imprimir"]')).not.toBeNull();
  });

  it('el botón de sin conexión descarga el documento y cambia a «Quitar»; otro toque lo quita', async () => {
    const host = mount(true);
    await wait();
    const button = () =>
      host.querySelector<HTMLButtonElement>(
        'button[aria-label$="de sin conexión"], button[aria-label="Disponible sin conexión"]',
      );
    expect(button()?.getAttribute('aria-pressed')).toBe('false');
    button()?.click();
    await wait(300);
    expect(button()?.getAttribute('aria-label')).toBe('Quitar de sin conexión');
    expect(button()?.getAttribute('aria-pressed')).toBe('true');
    button()?.click();
    await wait(300);
    expect(button()?.getAttribute('aria-label')).toBe(
      'Disponible sin conexión',
    );
  });

  it('el menú de la sesión es solo de la cuenta: configuración y salir, sin acciones del documento ni tema', async () => {
    const host = mount(true);
    await wait();
    const [trigger] = menuTriggers(host);
    if (!trigger) throw new Error('falta el menú de la sesión');
    const text = openMenu(trigger).textContent;
    expect(text).toContain('Configuración');
    expect(text).toContain('Salir');
    for (const gone of ['Imprimir', 'Llamada', 'Editar', 'Tema'])
      expect(text).not.toContain(gone);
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
