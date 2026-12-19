// @vitest-environment happy-dom
import type { ReviewComment, Thread } from '@colaboradocs/review-core';
import { OverlayProvider } from '@enrique/ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommentSource } from '../comments.types';
import CommentThread from './CommentThread';

const [waiting, setWaiting] = createSignal<string[]>([]);
const remove = vi.fn();
const setResolved = vi.fn();
const reply = vi.fn(async (..._args: unknown[]) => true);
const source: CommentSource = {
  me: () => ({ id: 'ana', isAdmin: true }),
  people: () => [],
  avatarAt: () => null,
  isPending: (id) => waiting().includes(id),
  add: vi.fn(async () => true),
  reply,
  edit: vi.fn(async () => true),
  remove,
  setResolved,
};

vi.mock('../../ReviewProvider/review.context', () => ({
  useReview: () => ({ snapshot: () => null }),
}));
vi.mock('../CommentComposer/CommentComposer', () => ({
  default: () => <div data-composer />,
}));

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  setWaiting([]);
});

const comment = (
  id: string,
  parentId: string | null = null,
): ReviewComment => ({
  id,
  blockId: 'b-1',
  parentId,
  authorId: 'ana',
  authorName: 'Ana',
  authorMunicipality: null,
  text: `Texto de ${id}`,
  blockExcerpt: '',
  createdAt: '2026-12-12T10:00:00.000Z',
  resolved: false,
});

function mount(thread: Thread) {
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(
    render(
      () => (
        <OverlayProvider>
          <CommentThread thread={thread} source={source} />
        </OverlayProvider>
      ),
      host,
    ),
  );
  return host;
}

const menus = (host: HTMLElement) =>
  host.querySelectorAll<HTMLElement>(
    'button[aria-label="Opciones del comentario"]',
  ).length;

/** El contenido del menú se monta al abrirse: se le avisa como lo haría el popover. */
async function chooseInMenu(host: HTMLElement, label: string) {
  const menu = host.querySelector<HTMLElement>('[popover]');
  menu?.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open' }));
  [...host.querySelectorAll('button')]
    .find((button) => button.textContent?.trim() === label)
    ?.click();
  await new Promise((resolve) => setTimeout(resolve, 400));
}

const replyButtons = (host: HTMLElement) =>
  host.querySelectorAll('button[aria-label="Responder"]').length;

const labels = (host: HTMLElement) =>
  [...host.querySelectorAll('button')].map((b) => b.textContent?.trim());

describe('CommentThread: comentarios que esperan en la cola', () => {
  it('uno enviado muestra su hora, «Responder» y su menú', () => {
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).not.toContain('pendiente de enviar');
    expect(replyButtons(host)).toBe(1);
    expect(menus(host)).toBe(1);
  });

  it('con respuestas se responde desde el final del hilo; «resuelto» se marca desde el menú de la raíz', async () => {
    const host = mount({ root: comment('c1'), replies: [comment('r1', 'c1')] });
    expect(replyButtons(host)).toBe(0);
    expect(labels(host)).toContain('Responder en el hilo');
    await chooseInMenu(host, 'Marcar resuelto');
    expect(setResolved).toHaveBeenCalledWith('c1', true);
  });

  it('«Eliminar» está en el menú del comentario', async () => {
    const host = mount({ root: comment('c1'), replies: [] });
    await chooseInMenu(host, 'Eliminar');
    expect(remove).toHaveBeenCalledWith('c1');
  });

  it('un comentario pendiente se marca, sin eliminar, responder ni resolver', () => {
    setWaiting(['c1']);
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).toContain('pendiente de enviar');
    expect(labels(host)).toEqual([]);
    expect(menus(host)).toBe(0);
  });

  it('una respuesta pendiente se marca, pero el hilo sigue siendo del servidor', () => {
    setWaiting(['r1']);
    const host = mount({ root: comment('c1'), replies: [comment('r1', 'c1')] });
    expect(host.textContent?.match(/pendiente de enviar/g)).toHaveLength(1);
    // Solo la respuesta pendiente pierde su menú; la raíz lo conserva.
    expect(menus(host)).toBe(1);
    expect(labels(host)).toContain('Responder en el hilo');
  });

  it('al enviarse, se quita la marca y vuelven las acciones', () => {
    setWaiting(['c1']);
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).toContain('pendiente de enviar');
    setWaiting([]);
    expect(host.textContent).not.toContain('pendiente de enviar');
    expect(replyButtons(host)).toBe(1);
  });
});

const press = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll('button')]
    .find(
      (button) =>
        button.textContent?.trim() === label ||
        button.getAttribute('aria-label') === label,
    )
    ?.click();

describe('CommentThread: plegar y responder', () => {
  const thread = () => ({
    root: comment('c1'),
    replies: [comment('r1', 'c1'), comment('r2', 'c1')],
  });

  it('plegado esconde las respuestas y pasa «Responder» a la raíz', () => {
    const host = mount(thread());
    expect(host.textContent).toContain('2 respuestas');
    expect(host.textContent).toContain('Texto de r1');

    press(host, '2 respuestas');
    expect(host.textContent).not.toContain('Texto de r1');
    expect(labels(host)).not.toContain('Responder en el hilo');
    expect(replyButtons(host)).toBe(1);

    press(host, '2 respuestas');
    expect(host.textContent).toContain('Texto de r2');
    expect(replyButtons(host)).toBe(0);
  });

  it('al responder se abre la caja y se quita el botón', () => {
    const host = mount(thread());
    expect(host.querySelector('[data-composer]')).toBeNull();
    press(host, 'Responder en el hilo');
    expect(host.querySelector('[data-composer]')).not.toBeNull();
    expect(labels(host)).not.toContain('Responder en el hilo');
  });

  it('un hilo resuelto dice quién lo resolvió y ofrece «Reabrir»', async () => {
    const host = mount({
      root: {
        ...comment('c1'),
        resolved: true,
        resolvedByName: 'Luis',
        resolvedAt: '2026-12-13T10:00:00.000Z',
      },
      replies: [],
    });
    expect(host.textContent).toContain('Resuelto por Luis · ');
    await chooseInMenu(host, 'Reabrir');
    expect(setResolved).toHaveBeenCalledWith('c1', false);
  });

  it('«Editar» es solo para lo propio', async () => {
    const host = mount({
      root: { ...comment('c1'), authorId: 'luis' },
      replies: [],
    });
    host
      .querySelector('[popover]')
      ?.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open' }));
    expect(labels(host)).toContain('Eliminar');
    expect(labels(host)).not.toContain('Editar');
  });
});
