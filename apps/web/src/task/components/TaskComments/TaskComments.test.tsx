// @vitest-environment happy-dom
import type { TaskComment } from '@colaboradocs/review-core';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TaskComments from './TaskComments';

type Pending = { id: string; text: string; createdAt: string };

const [pending, setPending] = createSignal<Pending[]>([]);
const listComments = vi.fn(
  async (_taskId: string): Promise<TaskComment[]> => [],
);
const addComment = vi.fn();

// La lista pide las fotos y la persona; aquí no hay sesión ni servidor.
vi.mock('@colaboradocs/review-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colaboradocs/review-ui')>()),
  useOverlay: () => ({ sheet: async () => undefined }),
  useReview: () => ({
    peopleAvatars: { urlFor: () => null },
    snapshot: () => null,
    session: () => ({
      reviewer: {
        id: 'ana',
        name: 'Ana',
        isAdmin: true,
        isAgent: false,
        municipality: 'Cali',
      },
    }),
    tasks: {
      listComments,
      addComment,
      people: () => [],
      loadPeople: async () => undefined,
      pendingComments: (taskId: string) => (taskId === 't1' ? pending() : []),
    },
  }),
}));

const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  setPending([]);
  listComments.mockReset();
  listComments.mockResolvedValue([]);
  addComment.mockReset();
});

async function mount(taskId = 't1') {
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <TaskComments taskId={taskId} />
        </LayersProvider>
      ),
      host,
    ),
  );
  await wait();
  return host;
}

const sent = (id: string, text: string): TaskComment => ({
  id,
  taskId: 't1',
  authorId: 'ana',
  authorName: 'Ana',
  authorMunicipality: null,
  authorAvatarAt: null,
  text,
  createdAt: '2026-12-12T10:00:00.000Z',
  editedAt: null,
});

describe('TaskComments: lo que espera en la cola', () => {
  it('un comentario pendiente se ve en la lista, marcado, y sin menú de opciones', async () => {
    listComments.mockResolvedValue([sent('c1', 'Ya enviado')]);
    setPending([
      { id: 'k1', text: 'Sin red', createdAt: '2026-12-12T11:00:00.000Z' },
    ]);
    const host = await mount();
    const rows = [...host.querySelectorAll('li')];
    expect(rows).toHaveLength(2);
    expect(rows[1]?.textContent).toContain('Sin red');
    expect(rows[1]?.textContent).toContain('pendiente de enviar');
    expect(rows[0]?.textContent).not.toContain('pendiente');
    // El enviado se puede editar o borrar; el pendiente todavía no.
    expect(
      rows[0]?.querySelector('[aria-label="Opciones del comentario"]'),
    ).not.toBeNull();
    expect(
      rows[1]?.querySelector('[aria-label="Opciones del comentario"]'),
    ).toBeNull();
    expect(host.textContent).toContain('Comentarios (2)');
    // Aparece como de quien entró.
    expect(rows[1]?.textContent).toContain('Ana');
  });

  it('comentar sin red deja el texto en la cola: se limpia la caja y no se agrega aparte', async () => {
    addComment.mockResolvedValue({ ok: true, queued: true });
    const host = await mount();
    const field = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Nuevo comentario"]',
    );
    if (!field) throw new Error('falta la caja');
    field.value = 'Hola sin red';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector<HTMLButtonElement>('button:not([aria-label])')?.click();
    await wait();
    expect(addComment).toHaveBeenCalledWith('t1', 'Hola sin red');
    expect(field.value).toBe('');
    // Lo muestra la cola (aquí vacía): no queda una copia suelta en la lista.
    expect(host.querySelectorAll('li')).toHaveLength(0);
  });

  it('con red el comentario enviado se agrega a la lista', async () => {
    addComment.mockResolvedValue({ ok: true, comment: sent('c9', 'Con red') });
    const host = await mount();
    const field = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Nuevo comentario"]',
    );
    if (!field) throw new Error('falta la caja');
    field.value = 'Con red';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector<HTMLButtonElement>('button:not([aria-label])')?.click();
    await wait();
    expect(host.querySelectorAll('li')).toHaveLength(1);
    expect(host.textContent).toContain('Con red');
  });

  it('cuando la cola envía uno, se vuelve a pedir la lista; si solo entra otro, no', async () => {
    const host = await mount();
    expect(listComments).toHaveBeenCalledTimes(1);
    setPending([
      { id: 'k1', text: 'Uno', createdAt: '2026-12-12T11:00:00.000Z' },
    ]);
    await wait();
    expect(listComments).toHaveBeenCalledTimes(1);
    listComments.mockResolvedValue([sent('c1', 'Uno')]);
    setPending([]);
    await wait();
    expect(listComments).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('Uno');
    expect(host.textContent).not.toContain('pendiente');
  });

  it('si la lista no cargó (sin conexión), lo escrito sin red se ve igual, debajo del aviso', async () => {
    listComments.mockRejectedValue(new Error('offline'));
    setPending([
      { id: 'k1', text: 'Sin red', createdAt: '2026-12-12T11:00:00.000Z' },
    ]);
    const host = await mount();
    expect(host.textContent).toContain('Reintentar');
    const rows = [...host.querySelectorAll('li')];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('Sin red');
    expect(rows[0]?.textContent).toContain('pendiente de enviar');
    // El contador no se muestra: la lista completa no llegó.
    expect(host.textContent).not.toContain('Comentarios (');
  });

  it('al volver a pedir la lista, lo que se está editando no se pierde', async () => {
    listComments.mockImplementation(async () => [sent('c1', 'Original')]);
    const host = await mount();
    host
      .querySelector('[popover]')
      ?.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open' }));
    [...host.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Editar')
      ?.click();
    await wait(400);
    const field = () => host.querySelector<HTMLTextAreaElement>('li textarea');
    const box = field();
    if (!box) throw new Error('falta la caja de edición');
    box.value = 'A medio escribir';
    box.dispatchEvent(new Event('input', { bubbles: true }));

    // La cola envía uno: la lista se vuelve a pedir y llega con objetos nuevos.
    setPending([
      { id: 'k1', text: 'Uno', createdAt: '2026-12-12T11:00:00.000Z' },
    ]);
    await wait();
    setPending([]);
    await wait();
    expect(listComments).toHaveBeenCalledTimes(2);
    expect(field()).toBe(box);
    expect(box.value).toBe('A medio escribir');
  });

  it('los pendientes de otra tarea no se mezclan', async () => {
    setPending([
      { id: 'k1', text: 'De t1', createdAt: '2026-12-12T11:00:00.000Z' },
    ]);
    const host = await mount('otra');
    expect(host.querySelectorAll('li')).toHaveLength(0);
  });
});
