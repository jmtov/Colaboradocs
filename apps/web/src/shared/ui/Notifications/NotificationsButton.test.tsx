// @vitest-environment happy-dom
import { ReviewProvider } from '@colaboradocs/review-ui';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationsButton from './NotificationsButton';

const me = { id: 'r1', name: 'Ana', isAdmin: false, municipality: null };

const thread = (rootId: string, over: object) => ({
  documentId: 'd',
  documentTitle: `Documento ${rootId}`,
  rootId,
  blockId: 'b1',
  blockExcerpt: 'Un párrafo',
  lastCommentId: `${rootId}-last`,
  lastAuthor: 'Claude',
  lastAuthorId: 'r2',
  lastAuthorAvatarAt: null,
  lastText: 'respondí',
  lastAt: '2026-11-10T10:00:00.000Z',
  unread: 0,
  resolved: false,
  ...over,
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];
let calls: string[] = [];

beforeEach(async () => {
  calls = [];
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      const body = url.endsWith('/notifications')
        ? {
            unread: 3,
            changes: [
              {
                documentId: 'otro',
                documentTitle: 'Documento cambiado',
                version: '2',
                actorId: 'r2',
                actorName: 'Claude',
                actorAvatarAt: null,
                at: '2026-11-11T10:00:00.000Z',
                seq: 7,
                unread: true,
              },
            ],
            threads: [
              thread('nuevo', { unread: 2, resolved: true }),
              thread('pendiente', {}),
            ],
          }
        : [];
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <ReviewProvider>
          <NotificationsButton />
        </ReviewProvider>
      ),
      host,
    ),
  );
  await wait();
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

const button = (text: string) => {
  const found = [...document.querySelectorAll('button')].find(
    (item) =>
      item.textContent?.trim() === text ||
      item.getAttribute('aria-label') === text,
  );
  if (!found) throw new Error(`no hay botón «${text}»`);
  return found;
};
const press = async (element: Element) => {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await wait();
};
const sheet = () => document.querySelector('dialog')?.textContent ?? '';

describe('campana de notificaciones', () => {
  it('cuenta solo lo sin leer y abre en ello; «Sin resolver» muestra los pendientes', async () => {
    const bell = button('Notificaciones: 3 sin leer');
    // El botón sigue siendo de solo ícono: la cuenta va al lado, no dentro.
    expect(bell.textContent).toBe('');
    expect(bell.nextElementSibling?.textContent).toBe('3');
    await press(bell);
    expect(sheet()).toContain('Documento nuevo');
    expect(sheet()).not.toContain('Documento pendiente');
    expect(sheet()).toContain('Publicó la versión 2');
    await press(button('Sin resolver'));
    expect(sheet()).toContain('Documento pendiente');
    expect(sheet()).not.toContain('Documento nuevo');
    expect(sheet()).not.toContain('Documento cambiado');
    await press(button('Todo'));
    expect(sheet()).toContain('Documento nuevo');
    expect(sheet()).toContain('Documento pendiente');
    expect(sheet()).toContain('Documento cambiado');
  });

  it('abrir un aviso de cambios lo da por visto y lleva al documento', async () => {
    await press(button('Notificaciones: 3 sin leer'));
    const notice = [...document.querySelectorAll('button')].find((item) =>
      item.textContent?.includes('Publicó la versión 2'),
    );
    await press(notice as Element);
    expect(calls).toContain('PUT /api/documents/otro/changes/read');
    expect(window.location.pathname).toBe('/d/otro');
  });

  it('«Marcar todo como leído» lo manda al servidor', async () => {
    await press(button('Notificaciones: 3 sin leer'));
    await press(button('Marcar todo como leído'));
    expect(calls).toContain('POST /api/notifications/read-all');
  });
});
