import type { TaskComment } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createEffect, createSignal, on, onMount } from 'solid-js';

/** Los comentarios de una tarea: se piden al abrir y se actualizan al comentar o borrar. */
export function useTaskComments(taskId: () => string) {
  const review = useReview();
  // null = todavía no llegaron.
  const [loaded, setComments] = createSignal<TaskComment[] | null>(null);
  const [failed, setFailed] = createSignal(false);
  // Por qué no se pudo comentar o borrar; se ve junto a la caja de texto.
  // El comentario que se está editando.
  const [editingId, setEditingId] = createSignal<string | null>(null);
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
      text: item.text,
      createdAt: item.createdAt,
      editedAt: null,
    }));
  };
  // Sin la lista (no cargó, sin red) los pendientes igual se ven: son lo que la persona acaba de escribir.
  const comments = () => {
    const current = loaded();
    if (current === null && pending().length === 0) return null;
    return [...(current ?? []), ...pending()];
  };
  const isPending = (comment: TaskComment) =>
    review.tasks
      .pendingComments(taskId())
      .some((item) => item.id === comment.id);

  // Cuando la cola envía uno, el servidor ya lo tiene con su id: se vuelve a pedir la lista.
  createEffect(
    on(
      () => review.tasks.pendingComments(taskId()).length,
      (count, before) => {
        if (before !== undefined && count < before) void load();
      },
    ),
  );

  async function send(value: string): Promise<boolean> {
    setError(undefined);
    const result = await review.tasks.addComment(taskId(), value);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    // Si quedó en la cola ya se ve en la lista, como pendiente.
    if ('comment' in result) {
      const { comment } = result;
      setComments((current) => [...(current ?? []), comment]);
    }
    return true;
  }

  function startEdit(comment: TaskComment) {
    setEditingId(comment.id);
    setError(undefined);
  }

  async function saveEdit(value: string): Promise<boolean> {
    const id = editingId();
    if (!id) return false;
    setError(undefined);
    const result = await review.tasks.editComment(taskId(), id, value);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    setComments((current) =>
      (current ?? []).map((item) => (item.id === id ? result.comment : item)),
    );
    setEditingId(null);
    return true;
  }

  async function remove(comment: TaskComment) {
    setError(undefined);
    const result = await review.tasks.removeComment(taskId(), comment.id);
    if (result.ok) {
      setComments((current) =>
        (current ?? []).filter((item) => item.id !== comment.id),
      );
    } else setError(result.message);
  }

  return {
    comments,
    failed,
    retry: () => void load(),
    error,
    people,
    send,
    remove,
    editingId,
    startEdit,
    cancelEdit: () => setEditingId(null),
    saveEdit,
    /** ¿Espera en la cola, sin enviarse todavía? */
    isPending,
    /** Edita solo quien lo escribió, y ya enviado. */
    canEdit: (comment: TaskComment) =>
      me()?.id === comment.authorId && !isPending(comment),
    /** Borra quien lo escribió o un admin, y ya enviado. */
    canRemove: (comment: TaskComment) => {
      const current = me();
      if (isPending(comment)) return false;
      return current?.isAdmin === true || current?.id === comment.authorId;
    },
  };
}
