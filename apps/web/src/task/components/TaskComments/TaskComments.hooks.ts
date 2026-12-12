import type { TaskComment } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createSignal, onMount } from 'solid-js';

/** Los comentarios de una tarea: se piden al abrir y se actualizan al comentar o borrar. */
export function useTaskComments(taskId: () => string) {
  const review = useReview();
  // null = todavía no llegaron.
  const [comments, setComments] = createSignal<TaskComment[] | null>(null);
  const [failed, setFailed] = createSignal(false);
  const [text, setText] = createSignal('');
  const [sending, setSending] = createSignal(false);
  // Por qué no se pudo comentar o borrar; se ve junto a la caja de texto.
  // El comentario que se está editando y su texto.
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [draft, setDraft] = createSignal('');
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

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  async function send() {
    const value = text().trim();
    if (!value || sending()) return;
    setSending(true);
    setError(undefined);
    const result = await review.tasks.addComment(taskId(), value);
    setSending(false);
    if (result.ok) {
      setComments((current) => [...(current ?? []), result.comment]);
      setText('');
    } else setError(result.message);
  }

  function startEdit(comment: TaskComment) {
    setEditingId(comment.id);
    setDraft(comment.text);
    setError(undefined);
  }

  async function saveEdit() {
    const id = editingId();
    const value = draft().trim();
    if (!id || !value) return;
    setError(undefined);
    const result = await review.tasks.editComment(taskId(), id, value);
    if (result.ok) {
      setComments((current) =>
        (current ?? []).map((item) => (item.id === id ? result.comment : item)),
      );
      setEditingId(null);
    } else setError(result.message);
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
    text,
    setText,
    sending,
    send,
    remove,
    editingId,
    draft,
    setDraft,
    startEdit,
    cancelEdit: () => setEditingId(null),
    saveEdit,
    /** Edita solo quien lo escribió. */
    canEdit: (comment: TaskComment) => me()?.id === comment.authorId,
    /** Borra quien lo escribió o un admin. */
    canRemove: (comment: TaskComment) => {
      const current = me();
      return current?.isAdmin === true || current?.id === comment.authorId;
    },
  };
}
