import {
  MAX_TASK_COMMENT_LENGTH,
  type TaskComment,
  threadsOf,
} from '@colaboradocs/review-core';
import { type CommentSource, useReview } from '@colaboradocs/review-ui';
import { createEffect, createSignal, on, onMount } from 'solid-js';

/** Los comentarios de una tarea: se piden al abrir y se actualizan al comentar o borrar. */
export function useTaskComments(taskId: () => string) {
  const review = useReview();
  // null = todavía no llegaron.
  const [loaded, setComments] = createSignal<TaskComment[] | null>(null);
  const [failed, setFailed] = createSignal(false);
  // Por qué no se pudo comentar, editar, borrar o resolver.
  const [error, setError] = createSignal<string | undefined>();

  async function load() {
    setFailed(false);
    try {
      setComments(await review.tasks.listComments(taskId()));
    } catch {
      setFailed(true);
    }
  }
  onMount(load);
  // Para mencionar: fuera de un documento no hay revisores cargados.
  onMount(() => {
    if (!review.snapshot() && review.tasks.people().length === 0) {
      void review.tasks.loadPeople();
    }
  });
  const people = () => {
    const reviewers = Object.values(review.snapshot()?.reviewers ?? {});
    return reviewers.length > 0 ? reviewers : review.tasks.people();
  };

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  /** Los comentarios hechos sin red que esperan para enviarse, como si ya estuvieran en la lista. */
  const pending = (): TaskComment[] => {
    const author = me();
    if (!author) return [];
    return review.tasks.pendingComments(taskId()).map((item) => ({
      id: item.id,
      taskId: taskId(),
      authorId: author.id,
      authorName: author.name,
      authorMunicipality: author.municipality ?? null,
      authorAvatarAt: null,
      parentId: item.parentId,
      text: item.text,
      createdAt: item.createdAt,
      editedAt: null,
      resolved: false,
    }));
  };
  // Sin la lista (no cargó, sin red) los pendientes igual se ven: son lo que la persona acaba de escribir.
  const comments = () => {
    const current = loaded();
    const waiting = pending();
    if (current === null && waiting.length === 0) return null;
    // Una respuesta cuyo hilo no está a la vista (la lista no cargó) se muestra suelta, no se pierde.
    const loadedIds = new Set((current ?? []).map((comment) => comment.id));
    const placed = waiting.map((comment) =>
      comment.parentId && !loadedIds.has(comment.parentId)
        ? { ...comment, parentId: null }
        : comment,
    );
    return [...(current ?? []), ...placed];
  };
  // Cuando la cola envía uno, el servidor ya lo tiene con su id: se vuelve a pedir la lista.
  createEffect(
    on(
      () => review.tasks.pendingComments(taskId()).length,
      (count, before) => {
        if (before !== undefined && count < before) void load();
      },
    ),
  );

  // Lo que comentan otras personas (o un agente) llega sin volver a abrir la tarea.
  createEffect(on(review.tasks.revision, () => void load(), { defer: true }));

  async function send(
    value: string,
    parentId: string | null,
  ): Promise<boolean> {
    setError(undefined);
    const result = await review.tasks.addComment(taskId(), value, parentId);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    // Si quedó en la cola ya se ve en la lista, como pendiente.
    if ('comment' in result) await load();
    return true;
  }

  /** Corre un cambio y vuelve a pedir la lista; si falla, dice por qué. */
  async function change(
    action: () => Promise<{ ok: true } | { ok: false; message: string }>,
  ): Promise<boolean> {
    setError(undefined);
    const result = await action();
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    await load();
    return true;
  }

  const source: CommentSource = {
    me,
    people,
    avatarAt: (comment) => (comment as TaskComment).authorAvatarAt,
    isPending: (id) =>
      review.tasks.pendingComments(taskId()).some((item) => item.id === id),
    add: (value) => send(value, null),
    reply: (root, value) => send(value, root.id),
    edit: (id, value) =>
      change(() => review.tasks.editComment(taskId(), id, value)),
    remove: (id) => change(() => review.tasks.removeComment(taskId(), id)),
    setResolved: (id, resolved) =>
      change(() => review.tasks.setCommentResolved(taskId(), id, resolved)),
    maxLength: MAX_TASK_COMMENT_LENGTH,
  };

  return {
    threads: () => threadsOf(comments() ?? []),
    source,
    incomplete: () => loaded() === null,
    failed,
    error,
    retry: () => void load(),
  };
}
