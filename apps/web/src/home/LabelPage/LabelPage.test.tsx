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

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const LABEL = {
  id: 'l1',
  name: 'Salud',
  groupId: null,
  description: 'Lo que toca a la salud del territorio.',
};
const OTHER = { id: 'l2', name: 'Tierra' };
const DOC = {
  description: null,
  version: '1',
  updated: '2026-11-01',
  type: 'minutes',
  date: '2026-11-01',
  owner: null,
  attendees: null,
  openThreads: 0,
  comments: 0,
  approvals: 0,
  lastActivityAt: null,
};
const DECK = {
  themeId: 'base',
  slides: 3,
  updatedAt: '2026-11-01T00:00:00Z',
  hasDraft: false,
};
const TASK = {
  documentId: null,
  documentTitle: null,
  blockId: null,
  assigneeId: 'p9',
  assigneeName: 'Luis',
  assigneeMunicipality: null,
  assigneeAvatarAt: null,
  dueDate: null,
  doneAt: null,
  status: 'doing',
  description: null,
  descriptionText: '',
  createdById: 'p9',
  createdByName: 'Luis',
  createdAt: '2026-11-01T00:00:00Z',
};
const ROLE = { id: 'role1', name: 'Responsable', permissions: ['label:edit'] };

type Detail = typeof LABEL & {
  assignments: {
    roleId: string;
    person: { id: string; name: string; avatarAt: null };
  }[];
  canEdit: boolean;
  canAssign: boolean;
};

type Call = { method: string; url: string; body: unknown };

function fakeApi(
  options: {
    detail?: Partial<Detail>;
    roles?: unknown[];
    /** Nada lleva la etiqueta. */
    nothingLabelled?: boolean;
  } = {},
) {
  const only = <T extends { labels: unknown[] }>(items: T[]) =>
    options.nothingLabelled
      ? items.filter((item) => !item.labels.includes(LABEL))
      : items;
  const calls: Call[] = [];
  let detail: Detail = {
    ...LABEL,
    assignments: [],
    canEdit: false,
    canAssign: false,
    ...options.detail,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (method !== 'GET') {
        calls.push({
          method,
          url,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
      }
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') {
        return json(
          only([
            {
              ...DOC,
              id: 'd1',
              title: 'Acta de salud',
              labels: [OTHER, LABEL],
            },
            { ...DOC, id: 'd2', title: 'Acta de tierra', labels: [OTHER] },
          ]),
        );
      }
      if (url === '/api/decks') {
        return json(
          only([
            { ...DECK, id: 'p1', title: 'Charla de salud', labels: [LABEL] },
            { ...DECK, id: 'p2', title: 'Charla de tierra', labels: [] },
          ]),
        );
      }
      if (url.startsWith('/api/tasks/people')) return json([]);
      if (url.startsWith('/api/tasks')) {
        return json(
          only([
            { ...TASK, id: 't1', title: 'Visitar el puesto', labels: [LABEL] },
            { ...TASK, id: 't2', title: 'Otra cosa', labels: [OTHER] },
          ]),
        );
      }
      if (url === '/api/labels') return json([LABEL, OTHER]);
      if (url === '/api/label-groups') return json([]);
      if (url === '/api/label-roles') return json(options.roles ?? [ROLE]);
      if (url === '/api/labels/l1' && method === 'GET') return json(detail);
      if (url === '/api/labels/l1' && method === 'PATCH') {
        const description = JSON.parse(String(init?.body)).description;
        detail = { ...detail, description };
        return json({ ...LABEL, description });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount() {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

const buttons = (text: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].filter((item) =>
    item.textContent?.trim().startsWith(text),
  );

beforeEach(() => {
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/etiquetas/l1');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('página de una etiqueta', () => {
  it('muestra el nombre, la descripción y solo lo que lleva esa etiqueta', async () => {
    fakeApi();
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('Salud');
    expect(host.textContent).toContain(
      'Lo que toca a la salud del territorio.',
    );
    expect(host.textContent).toContain('Acta de salud');
    expect(host.textContent).not.toContain('Acta de tierra');
    expect(host.textContent).toContain('Charla de salud');
    expect(host.textContent).not.toContain('Charla de tierra');
    expect(host.textContent).toContain('Visitar el puesto');
    expect(host.textContent).not.toContain('Otra cosa');
  });

  it('quien no puede editar no ve los botones de editar', async () => {
    fakeApi();
    const host = mount();
    await wait(300);
    expect(buttons('Editar', host)).toHaveLength(0);
  });

  it('sin responsables avisa; con ellos, los lista bajo su rol', async () => {
    fakeApi();
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('Sin responsable.');
    for (const dispose of disposers.splice(0)) dispose();
    document.body.innerHTML = '';
    fakeApi({
      detail: {
        assignments: [
          {
            roleId: 'role1',
            person: { id: 'p9', name: 'Marta', avatarAt: null },
          },
        ],
      },
    });
    const other = mount();
    await wait(300);
    expect(other.textContent).not.toContain('Sin responsable.');
    expect(other.textContent).toContain('Responsable');
    expect(other.textContent).toContain('Marta');
    expect(other.textContent).toContain('Personas');
    // Tocar la tarjeta de la persona abre su información.
    const card = [...other.querySelectorAll('button')].find((item) =>
      item.textContent?.includes('Marta'),
    );
    card?.click();
    await wait(300);
    expect(document.body.querySelector('dialog[open]')?.textContent).toContain(
      'Marta',
    );
  });

  it('las secciones sin nada no se muestran', async () => {
    fakeApi({ nothingLabelled: true });
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('Salud');
    expect(host.textContent).not.toContain('Documentos');
    expect(host.textContent).not.toContain('Presentaciones');
    expect(host.textContent).not.toContain('Tareas');
  });

  it('quien puede editar cambia la descripción y manda solo eso', async () => {
    const calls = fakeApi({ detail: { canEdit: true } });
    const host = mount();
    await wait(300);
    buttons('Editar', host)[0]?.click();
    await wait(300);
    const field = document.body.querySelector<HTMLTextAreaElement>(
      'dialog[open] textarea',
    );
    if (!field) throw new Error('falta el campo de la hoja');
    expect(field.value).toBe('Lo que toca a la salud del territorio.');
    field.value = '  Nuevo texto ';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    buttons('Guardar').at(-1)?.click();
    await wait(300);
    expect(calls).toEqual([
      {
        method: 'PATCH',
        url: '/api/labels/l1',
        body: { description: 'Nuevo texto' },
      },
    ]);
    expect(host.textContent).toContain('Nuevo texto');
  });

  it('quien solo asigna no ve el nombre ni la descripción en el drawer', async () => {
    fakeApi({ detail: { canAssign: true } });
    const host = mount();
    await wait(300);
    buttons('Editar', host)[0]?.click();
    await wait(400);
    const sheet = document.body.querySelector('dialog[open]');
    expect(sheet?.querySelector('textarea')).toBeNull();
    expect(sheet?.textContent).not.toContain('Nombre');
    expect(sheet?.textContent).toContain('Responsable');
  });

  it('una etiqueta que no existe lo dice', async () => {
    fakeApi();
    window.history.replaceState(null, '', '/etiquetas/no-existe');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('Esta etiqueta ya no existe.');
  });
});
