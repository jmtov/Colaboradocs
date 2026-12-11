// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';

const me = {
  id: 'r1',
  name: 'Ana',
  isAdmin: false,
  isAgent: false,
  municipality: null,
};

function task(id: string, title: string, dueDate: string, extra = {}) {
  return {
    id,
    title,
    documentId: null,
    documentTitle: null,
    blockId: null,
    assigneeId: 'r1',
    assigneeName: 'Ana',
    description: null,
    descriptionText: '',
    assigneeAvatarAt: null,
    assigneeMunicipality: null,
    dueDate,
    doneAt: null,
    status: 'todo',
    labels: [],
    createdById: 'r1',
    createdByName: 'Ana',
    createdAt: '2026-11-01T10:00:00.000Z',
    ...extra,
  };
}

const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

/** Espera hasta ~500 ms a que se cumpla `check`; si no, sigue y que el `expect` diga qué faltó. */
async function until(check: () => boolean, ms = 500) {
  const end = Date.now() + ms;
  while (!check() && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** Fija `navigator.onLine` (la pista de red que lee la app). */
function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    get: () => value,
  });
}

/**
 * API falsa: espacio, documentos y etiquetas vacíos; `/api/tasks` (GET) responde lo que diga `onTasks`
 * en cada llamada, para poder fallar la primera vez y responder bien después.
 */
function fakeApi(onTasks: () => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status });
    const method = init?.method ?? 'GET';
    if (url === '/api/space') return json({ name: 'Mi espacio' });
    if (url === '/api/documents') return json([]);
    if (url === '/api/labels') return json([]);
    if (url === '/api/tasks' && method === 'GET') return onTasks();
    return json({ error: 'not_found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/tareas');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
  setOnline(true);
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  delete (navigator as { onLine?: boolean }).onLine;
  vi.unstubAllGlobals();
});

describe('TasksTab: error al cargar', () => {
  it('con red, un fallo dice que no se pudo cargar y nombra las tareas', async () => {
    setOnline(true);
    fakeApi(
      () => new Response(JSON.stringify({ error: 'boom' }), { status: 500 }),
    );
    const host = mount();
    await until(() => host.textContent?.includes('No se pudo cargar') ?? false);
    expect(host.textContent).toContain('No se pudo cargar');
    expect(host.textContent).toContain(
      'No pudimos traer las tareas. Intenta de nuevo.',
    );
    expect(host.textContent).not.toContain('No se pudieron cargar las tareas');
  });

  it('«Reintentar» vuelve a pedir /api/tasks y pinta la lista', async () => {
    setOnline(true);
    let failing = true;
    const fetchMock = fakeApi(() =>
      failing
        ? new Response(JSON.stringify({ error: 'boom' }), { status: 500 })
        : new Response(
            JSON.stringify([task('a', 'Tarea reconocible', '2026-12-20')]),
            { status: 200 },
          ),
    );
    const host = mount();
    await until(() => host.textContent?.includes('No se pudo cargar') ?? false);
    expect(host.textContent).toContain('No se pudo cargar');
    expect(host.textContent).not.toContain('Tarea reconocible');

    const retry = [...host.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Reintentar',
    );
    expect(retry).toBeDefined();

    failing = false;
    const callsBefore = fetchMock.mock.calls.filter(
      ([url]) => url === '/api/tasks',
    ).length;
    retry?.click();

    await until(() => host.textContent?.includes('Tarea reconocible') ?? false);
    expect(host.textContent).toContain('Tarea reconocible');
    expect(host.textContent).not.toContain('No se pudo cargar');
    const callsAfter = fetchMock.mock.calls.filter(
      ([url]) => url === '/api/tasks',
    ).length;
    expect(callsAfter).toBeGreaterThan(callsBefore);
  });

  it('sin red, dice «Sin conexión»', async () => {
    setOnline(false);
    fakeApi(() => {
      throw new TypeError('Failed to fetch');
    });
    const host = mount();
    await until(() => host.textContent?.includes('Sin conexión') ?? false);
    expect(host.textContent).toContain('Sin conexión');
    expect(host.textContent).toContain(
      'Verás las tareas cuando vuelva la red.',
    );
  });
});
