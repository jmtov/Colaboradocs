// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import { openMenus } from '@/shared/test/openMenus';

const me = {
  id: 'r1',
  name: 'Ana',
  isAdmin: false,
  isAgent: false,
  municipality: null,
};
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

function task(id: string, title: string, assigneeId: string, extra = {}) {
  return {
    id,
    title,
    documentId: 'uno',
    documentTitle: 'Título de uno',
    blockId: null,
    assigneeId,
    assigneeName: assigneeId === 'r1' ? 'Ana' : 'Luis Gómez',
    description: null,
    descriptionText: '',
    assigneeAvatarAt: null,
    assigneeMunicipality: assigneeId === 'r1' ? null : 'Zona B',
    dueDate: '2099-01-01',
    doneAt: null,
    status: 'todo',
    labels: [],
    blockedReason: null,
    createdById: 'r9',
    createdByName: 'Quique',
    createdAt: '2026-11-01T10:00:00.000Z',
    ...extra,
  };
}

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

function fakeApi(tasks: object[], managedLabelIds: string[] = []) {
  const patches: { url: string; body: unknown }[] = [];
  const created: unknown[] = [];
  const deleted: string[] = [];
  const comments: Record<string, unknown>[] = [];
  const commentsPosted: unknown[] = [];
  const commentsEdited: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([listItem]);
      if (url === '/api/documents/uno/content') return json(content);
      if (url === '/api/documents/uno/review') {
        return json({ me, comments: [], approvals: [], reviewers: {} });
      }
      if (url === '/api/tasks?document=uno') return json(tasks);
      if (url.endsWith('/comments') && (init?.method ?? 'GET') === 'GET') {
        return json(comments);
      }
      if (/\/comments\/c1$/.test(url) && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        commentsEdited.push(body);
        return json({
          ...comments[0],
          text: body.text,
          editedAt: '2026-12-11T10:30:00.000Z',
        });
      }
      if (url.endsWith('/comments') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        commentsPosted.push(body);
        return json(
          {
            id: 'c9',
            taskId: 'a',
            authorId: 'r1',
            authorName: 'Ana',
            authorMunicipality: null,
            authorAvatarAt: null,
            text: body.text,
            createdAt: '2026-12-11T10:00:00.000Z',
            editedAt: null,
          },
          201,
        );
      }
      if (url === '/api/tasks/managed-labels') return json(managedLabelIds);
      if (url === '/api/tasks' && init?.method === 'POST') {
        created.push(JSON.parse(String(init.body)));
        return json({});
      }
      if (url.startsWith('/api/tasks/') && init?.method === 'DELETE') {
        deleted.push(url);
        return json({});
      }
      if (url.startsWith('/api/tasks/') && init?.method === 'PATCH') {
        patches.push({ url, body: JSON.parse(String(init.body)) });
        return json({});
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return {
    patches,
    created,
    deleted,
    comments,
    commentsPosted,
    commentsEdited,
  };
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

describe('Tareas al pie del documento', () => {
  it('lista las tareas de todas las personas, con quién las tiene', async () => {
    fakeApi([task('a', 'Mía', 'r1'), task('b', 'De Luis', 'r2')]);
    const host = mount();
    await wait(300);
    const section = host.querySelector('#tareas') as HTMLElement;
    expect(section.querySelector('h2')?.textContent).toBe('Tareas');
    expect(section.textContent).toContain('Mía');
    expect(section.textContent).toContain('De Luis');
    expect(section.textContent).toContain('Luis Gómez (Zona B)');
  });

  it('solo se pueden marcar las propias: las de otras personas no responden', async () => {
    const { patches } = fakeApi([
      task('a', 'Mía', 'r1'),
      task('b', 'De Luis', 'r2'),
    ]);
    const host = mount();
    await wait(300);
    const checks = [
      ...host.querySelectorAll<HTMLButtonElement>(
        '#tareas button[aria-pressed]',
      ),
    ];
    expect(checks.map((item) => item.disabled)).toEqual([false, true]);
    checks[0]?.click();
    await wait(200);
    expect(patches).toEqual([{ url: '/api/tasks/a', body: { done: true } }]);
  });

  it('sin tareas la sección sigue, para poder crear la primera', async () => {
    fakeApi([]);
    const host = mount();
    await wait(300);
    const section = host.querySelector('#tareas') as HTMLElement;
    expect(section.querySelectorAll('li')).toHaveLength(0);
    expect(section.textContent).toContain('Nueva tarea');
  });

  it('«Nueva tarea» crea una de este documento, sin entrar al editor', async () => {
    const { created } = fakeApi([]);
    const host = mount();
    await wait(300);
    button(host, 'Nueva tarea').click();
    await wait(300);
    // el documento ya está dado: no hay selector
    expect(document.body.querySelector('dialog[open] select')).toBeNull();
    const [title, date] = [
      ...document.body.querySelectorAll('dialog[open] input'),
    ] as HTMLInputElement[];
    if (!title || !date) throw new Error('faltan los campos de la tarea');
    write(title, 'Invitar a los de la zona B');
    write(date, '2099-02-03');
    await wait(20);
    button(document.body, 'Crear tarea').click();
    await wait(300);
    expect(created).toMatchObject([
      {
        title: 'Invitar a los de la zona B',
        dueDate: '2099-02-03',
        documentId: 'uno',
      },
    ]);
  });

  it('la tarea de otra persona solo ofrece «Asignármela»; la propia, además editar', async () => {
    fakeApi([
      task('a', 'Creada por mí', 'r2', { createdById: 'r1' }),
      task('b', 'De otra persona', 'r2'),
    ]);
    const host = mount();
    await wait(300);
    const menus = host.querySelectorAll(
      '#tareas button[aria-label^="Acciones de la tarea"]',
    );
    expect(menus).toHaveLength(2);
    openMenus(host);
    const labels = [
      ...host.querySelectorAll<HTMLButtonElement>('#tareas [popover] button'),
    ].map((element) => element.textContent?.trim() ?? '');
    expect(labels.filter((l) => l.startsWith('Asignármela'))).toHaveLength(2);
    expect(labels.filter((l) => l.startsWith('Editar'))).toHaveLength(1);
  });

  it('quien cuida la etiqueta de una tarea puede editarla y reasignarla; la de otra etiqueta, no', async () => {
    fakeApi(
      [
        task('a', 'Del eje', 'r2', { labels: [{ id: 'eje', name: 'Eje' }] }),
        task('b', 'De otro eje', 'r2', {
          labels: [{ id: 'otro', name: 'Otro' }],
        }),
      ],
      ['eje'],
    );
    const host = mount();
    await wait(300);
    openMenus(host);
    const menuLabels = [
      ...host.querySelectorAll<HTMLElement>('#tareas [popover]'),
    ].map((menu) =>
      [...menu.querySelectorAll('button')].map(
        (element) => element.textContent?.trim() ?? '',
      ),
    );
    expect(menuLabels).toHaveLength(2);
    const [mine, other] = menuLabels;
    expect(mine?.some((label) => label.startsWith('Editar'))).toBe(true);
    expect(mine?.some((label) => label.startsWith('Reasignar'))).toBe(true);
    expect(other?.some((label) => label.startsWith('Editar'))).toBe(false);
    expect(other?.some((label) => label.startsWith('Reasignar'))).toBe(false);
  });

  it('«Editar» cambia el título y la fecha, y envía solo lo que cambió', async () => {
    const { patches } = fakeApi([
      task('a', 'Escribir', 'r1', { createdById: 'r1' }),
    ]);
    const host = mount();
    await wait(300);
    item(host, 'Editar').click();
    await wait(300);
    const [title, date] = [
      ...document.body.querySelectorAll('dialog[open] input'),
    ] as HTMLInputElement[];
    if (!title || !date) throw new Error('faltan los campos de la tarea');
    expect(title.value).toBe('Escribir');
    write(title, 'Escribir a todas');
    write(date, '2099-03-04');
    await wait(20);
    button(document.body, 'Guardar').click();
    await wait(300);
    expect(patches).toEqual([
      {
        url: '/api/tasks/a',
        body: { title: 'Escribir a todas', dueDate: '2099-03-04' },
      },
    ]);
  });

  it('una tarea bloqueada muestra su motivo, y «Marcar bloqueada» manda el motivo', async () => {
    const { patches } = fakeApi([
      task('a', 'Frenada', 'r1', { blockedReason: 'Falta el audio' }),
      task('b', 'Libre', 'r1'),
    ]);
    const host = mount();
    await wait(300);
    const section = host.querySelector('#tareas') as HTMLElement;
    expect(section.textContent).toContain('Falta el audio');
    openMenus(host);
    const labels = [...section.querySelectorAll('[popover]')].map((menu) =>
      [...menu.querySelectorAll('button')].map(
        (b) => b.textContent?.trim() ?? '',
      ),
    );
    expect(labels.flat().some((l) => l.startsWith('Cambiar el bloqueo'))).toBe(
      true,
    );
    expect(labels.flat().some((l) => l.startsWith('Marcar bloqueada'))).toBe(
      true,
    );
    // la que no tiene el bloqueo: se marca con un motivo
    const marks = [
      ...section.querySelectorAll<HTMLButtonElement>('[popover] button'),
    ].filter((b) => b.textContent?.trim().startsWith('Marcar bloqueada'));
    marks[0]?.click();
    await wait(300);
    const input =
      document.body.querySelector<HTMLInputElement>('dialog[open] input');
    if (!input) throw new Error('falta el campo del motivo');
    write(input, 'Esperando al diseño');
    await wait(20);
    button(document.body, 'Guardar').click();
    await wait(300);
    expect(patches).toEqual([
      { url: '/api/tasks/b', body: { blockedReason: 'Esperando al diseño' } },
    ]);
  });

  it('en el detalle se ven los comentarios y se puede comentar', async () => {
    const { comments, commentsPosted } = fakeApi([task('a', 'Escribir', 'r1')]);
    comments.push({
      id: 'c1',
      taskId: 'a',
      authorId: 'r1',
      authorName: 'Ana',
      authorMunicipality: null,
      authorAvatarAt: null,
      text: 'Ya hablé con ella',
      createdAt: '2026-12-11T09:00:00.000Z',
      editedAt: null,
    });
    const host = mount();
    await wait(300);
    button(host, 'Escribir').click();
    await wait(300);
    const dialog = document.body.querySelector('dialog[open]') as HTMLElement;
    expect(dialog.textContent).toContain('Ya hablé con ella');
    const box = dialog.querySelector<HTMLTextAreaElement>('textarea');
    if (!box) throw new Error('falta la caja del comentario');
    box.value = 'Listo, la reviso';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    button(dialog, 'Comentar').click();
    await wait(300);
    expect(commentsPosted).toEqual([{ text: 'Listo, la reviso' }]);
    expect(dialog.textContent).toContain('Listo, la reviso');
  });

  it('un comentario propio se edita desde su menú de opciones y queda «editado»', async () => {
    const { comments, commentsEdited } = fakeApi([task('a', 'Escribir', 'r1')]);
    comments.push({
      id: 'c1',
      taskId: 'a',
      authorId: 'r1',
      authorName: 'Ana',
      authorMunicipality: null,
      authorAvatarAt: null,
      text: 'Primera versión',
      createdAt: '2026-12-11T09:00:00.000Z',
      editedAt: null,
    });
    const host = mount();
    await wait(300);
    button(host, 'Escribir').click();
    await wait(300);
    const dialog = document.body.querySelector('dialog[open]') as HTMLElement;
    openMenus(dialog);
    const edit = [
      ...dialog.querySelectorAll<HTMLButtonElement>('[popover] button'),
    ].find((b) => b.textContent?.trim().startsWith('Editar'));
    edit?.click();
    await wait(100);
    const box = dialog.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Editar el comentario"]',
    );
    if (!box) throw new Error('falta la caja de edición');
    box.value = 'Segunda versión';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    button(dialog, 'Guardar').click();
    await wait(300);
    expect(commentsEdited).toEqual([{ text: 'Segunda versión' }]);
    expect(dialog.textContent).toContain('Segunda versión');
    expect(dialog.textContent).toContain('editado');
  });

  it('«Eliminar» pide confirmar y luego borra la tarea', async () => {
    const { deleted } = fakeApi([
      task('a', 'Escribir', 'r1', { createdById: 'r1' }),
    ]);
    const host = mount();
    await wait(300);
    item(host, 'Eliminar').click();
    await wait(50);
    expect(deleted).toEqual([]);
    item(host, 'Eliminar').click();
    await wait(200);
    expect(deleted).toEqual(['/api/tasks/a']);
  });
});

function item(host: HTMLElement, label: string) {
  openMenus(host);
  const found = [
    ...host.querySelectorAll<HTMLButtonElement>('#tareas [popover] button'),
  ].find((element) => element.textContent?.trim().startsWith(label));
  if (!found) throw new Error(`no hay «${label}»`);
  return found;
}

function button(root: HTMLElement, label: string) {
  const found = [...root.querySelectorAll('button')].find(
    (element) => element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no hay botón «${label}»`);
  return found;
}

function write(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
