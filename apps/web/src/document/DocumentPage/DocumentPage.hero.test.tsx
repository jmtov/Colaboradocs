// @vitest-environment happy-dom

import type { DocumentContent } from '@colaboradocs/review-core';
import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentPage from './DocumentPage';

const me = { id: 'r1', name: 'Ana', isAdmin: false, municipality: null };
const base: DocumentContent = {
  id: 'uno',
  title: 'Reglamento',
  version: '0.2',
  updated: '2026-11-10',
  sources: [],
  sections: [
    { id: 'a', num: '1', title: 'A', status: 'borrador', html: '<p>x</p>' },
  ],
};

const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

function mount(content: DocumentContent) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider documentId="uno">
            <DocumentPage content={content} />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host;
}

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  localStorage.setItem('review:howto-dismissed', '1');
  window.scrollTo = () => {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      let body: unknown = [];
      if (url.endsWith('/review')) {
        body = { me, comments: [], approvals: [], reviewers: {} };
      }
      if (url.endsWith('/access')) {
        body = {
          canEdit: false,
          canManage: false,
          createdBy: { id: 'r1', name: 'Ana' },
          createdAt: '2026-11-09T12:00:00.000Z',
          updatedBy: null,
          updatedAt: null,
          editors: { people: [], labelIds: [] },
        };
      }
      if (url.endsWith('/versions')) {
        body = [
          {
            version: '0.2',
            at: '2026-11-10T12:00:00.000Z',
            by: { name: 'Luis', municipality: null },
            byId: 'r2',
            current: true,
          },
          {
            version: '',
            at: '2026-11-09T12:00:00.000Z',
            by: { name: 'Ana', municipality: null },
            byId: 'r1',
            current: false,
            created: true,
          },
        ];
      }
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('cabecera del documento', () => {
  it('muestra la descripción bajo el título', async () => {
    const host = mount({ ...base, description: 'Reglas de la asamblea.' });
    await wait();
    expect(host.querySelector('h1')?.textContent).toBe('Reglamento');
    expect(host.textContent).toContain('Reglas de la asamblea.');
  });

  it('si el documento trae su propio texto de apertura, ese gana', async () => {
    const host = mount({
      ...base,
      description: 'La de la tarjeta.',
      lead: 'La de la apertura.',
    });
    await wait();
    expect(host.textContent).toContain('La de la apertura.');
    expect(host.textContent).not.toContain('La de la tarjeta.');
  });

  it('tocar «Creado por» abre las versiones, con quién y cuándo, y la foto abre a la persona', async () => {
    const host = mount({ ...base, description: 'Reglas.' });
    await wait(120);
    const credits = host.querySelector(
      'button[title="Ver el historial de versiones"]',
    ) as HTMLButtonElement;
    expect(credits.textContent).toContain('Creado por Ana');
    credits.click();
    await wait(400);
    const sheet = document.querySelector('dialog[open]') as HTMLElement;
    expect(sheet.textContent).toContain('Versiones');
    expect(sheet.textContent).toContain('Publicada el');
    expect(sheet.textContent).toMatch(/Creado el .* a las \d{1,2}:\d{2}/);
    const photo = sheet.querySelector(
      'button[title="Ver quién es"]',
    ) as HTMLButtonElement;
    photo.click();
    await wait(400);
    const open = [...document.querySelectorAll('dialog[open]')];
    expect(open.at(-1)?.textContent).toContain('Luis');
  });
});
