// @vitest-environment happy-dom
import type { ReviewComment, Thread } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ThreadView from './ThreadView';

const [waiting, setWaiting] = createSignal<{ id: string }[]>([]);
const deleteComment = vi.fn();

vi.mock('../../../ReviewProvider/review.context', () => ({
  useReview: () => ({
    snapshot: () => ({ me: { id: 'ana', isAdmin: true } }),
    sync: { waiting },
    addComment: vi.fn(),
    deleteComment,
    setResolved: vi.fn(),
  }),
}));
vi.mock('../../../overlay/useOverlay', () => ({
  useOverlay: () => ({ sheet: vi.fn(), isOpen: () => false }),
}));
vi.mock('../../../comments/CommentComposer/CommentComposer', () => ({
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
  disposers.push(render(() => <ThreadView thread={thread} excerpt="" />, host));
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

const labels = (host: HTMLElement) =>
  [...host.querySelectorAll('button')].map((b) => b.textContent?.trim());

describe('ThreadView: comentarios que esperan en la cola', () => {
  it('uno enviado muestra su hora y sus acciones', () => {
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).not.toContain('pendiente de enviar');
    expect(labels(host)).toEqual(
      expect.arrayContaining(['Responder', 'Marcar resuelto']),
    );
    expect(menus(host)).toBe(1);
  });

  it('«Eliminar» está en el menú del comentario', async () => {
    const host = mount({ root: comment('c1'), replies: [] });
    await chooseInMenu(host, 'Eliminar');
    expect(deleteComment).toHaveBeenCalledWith('c1');
  });

  it('un comentario pendiente se marca, sin eliminar, responder ni resolver', () => {
    setWaiting([{ id: 'c1' }]);
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).toContain('pendiente de enviar');
    expect(labels(host)).toEqual([]);
    expect(menus(host)).toBe(0);
  });

  it('una respuesta pendiente se marca, pero el hilo sigue siendo del servidor', () => {
    setWaiting([{ id: 'r1' }]);
    const host = mount({ root: comment('c1'), replies: [comment('r1', 'c1')] });
    expect(host.textContent?.match(/pendiente de enviar/g)).toHaveLength(1);
    // Solo la respuesta pendiente pierde su menú; la raíz lo conserva.
    expect(menus(host)).toBe(1);
    expect(labels(host)).toEqual(
      expect.arrayContaining(['Responder', 'Marcar resuelto']),
    );
  });

  it('al enviarse, se quita la marca y vuelven las acciones', () => {
    setWaiting([{ id: 'c1' }]);
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).toContain('pendiente de enviar');
    setWaiting([]);
    expect(host.textContent).not.toContain('pendiente de enviar');
    expect(labels(host)).toContain('Responder');
  });
});
