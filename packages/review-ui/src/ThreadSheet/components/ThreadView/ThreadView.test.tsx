// @vitest-environment happy-dom
import type { ReviewComment, Thread } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ThreadView from './ThreadView';

const [waiting, setWaiting] = createSignal<{ id: string }[]>([]);

vi.mock('../../../ReviewProvider/review.context', () => ({
  useReview: () => ({
    snapshot: () => ({ me: { id: 'ana', isAdmin: true } }),
    sync: { waiting },
    addComment: vi.fn(),
    deleteComment: vi.fn(),
    setResolved: vi.fn(),
  }),
}));
vi.mock('../../../overlay/useOverlay', () => ({
  useOverlay: () => ({ sheet: vi.fn(), isOpen: () => false }),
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
  disposers.push(render(() => <ThreadView thread={thread} excerpt="" />, host));
  return host;
}

const labels = (host: HTMLElement) =>
  [...host.querySelectorAll('button')].map((b) => b.textContent?.trim());

describe('ThreadView: comentarios que esperan en la cola', () => {
  it('uno enviado muestra su hora y sus acciones', () => {
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).not.toContain('pendiente de enviar');
    expect(labels(host)).toEqual(
      expect.arrayContaining(['Eliminar', 'Responder', 'Marcar resuelto']),
    );
  });

  it('un comentario pendiente se marca, sin eliminar, responder ni resolver', () => {
    setWaiting([{ id: 'c1' }]);
    const host = mount({ root: comment('c1'), replies: [] });
    expect(host.textContent).toContain('pendiente de enviar');
    expect(labels(host)).toEqual([]);
  });

  it('una respuesta pendiente se marca, pero el hilo sigue siendo del servidor', () => {
    setWaiting([{ id: 'r1' }]);
    const host = mount({ root: comment('c1'), replies: [comment('r1', 'c1')] });
    expect(host.textContent?.match(/pendiente de enviar/g)).toHaveLength(1);
    // Solo la respuesta pendiente pierde «Eliminar»; la raíz conserva las suyas.
    expect(labels(host).filter((l) => l === 'Eliminar')).toHaveLength(1);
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
