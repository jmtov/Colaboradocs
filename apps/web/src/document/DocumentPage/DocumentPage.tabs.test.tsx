// @vitest-environment happy-dom

import type { DocumentContent } from '@colaboradocs/review-core';
import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentPage from './DocumentPage';

const me = { id: 'r1', name: 'Ana', isAdmin: false, municipality: null };
const content: DocumentContent = {
  id: 'uno',
  title: 'Reglamento',
  version: '0.2',
  updated: '2026-11-10',
  sources: [],
  sections: [
    { id: 'a', num: '1', title: 'A', status: 'borrador', html: '<p>Texto</p>' },
  ],
};
const task = {
  id: 't1',
  title: 'Revisar el artículo 3',
  documentId: 'uno',
  documentTitle: 'Reglamento',
  blockId: null,
  assigneeId: 'r1',
  assigneeName: 'Ana',
  assigneeAvatarAt: null,
  assigneeMunicipality: null,
  description: null,
  descriptionText: '',
  dueDate: '2026-12-20',
  doneAt: null,
  status: 'todo',
  labels: [],
  createdById: 'r1',
  createdByName: 'Ana',
  createdAt: '2026-11-01T10:00:00.000Z',
};

const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

/** Pone la URL (y avisa al router) antes de montar la página. */
function goTo(url: string) {
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function mount() {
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
      if (url === '/api/tasks?document=uno') body = [task];
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
  goTo('/');
});

describe('tabs del documento', () => {
  it('entra por «Contenido», con las tareas contadas en su tab y sin la lista a la vista', async () => {
    goTo('/d/uno');
    const host = mount();
    await wait();
    const tabs = [...host.querySelectorAll('nav[aria-label] a')];
    expect(
      tabs.map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual([
      expect.stringContaining('Contenido'),
      expect.stringMatching(/Tareas.*1/),
    ]);
    expect(host.textContent).toContain('Texto');
    expect(host.textContent).not.toContain('Revisar el artículo 3');
    expect(tabs[1]?.getAttribute('href')).toBe('/d/uno?seccion=tareas');
  });

  it('con ?seccion=tareas muestra la lista de tareas de este documento, no el texto', async () => {
    goTo('/d/uno?seccion=tareas');
    const host = mount();
    await wait(200);
    expect(host.textContent).toContain('Revisar el artículo 3');
    expect(host.textContent).not.toContain('Texto');
    expect(
      host.querySelector('button[aria-label="Nueva tarea"]'),
    ).not.toBeNull();
  });
});
