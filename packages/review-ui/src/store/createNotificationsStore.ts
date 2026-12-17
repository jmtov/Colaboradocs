import type {
  NotificationChange,
  Notifications,
  NotificationThread,
} from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';

/** Lo que pide atención en todos los documentos. `data` es null mientras no se sepa. */
export function createNotificationsStore(api: ReviewApi) {
  const [data, setData] = createSignal<Notifications | null>(null);

  async function load() {
    try {
      const fetched = await api.fetchNotifications();
      // Una instancia sin la migración (o un intermediario) puede contestar otra cosa.
      if (Array.isArray(fetched.threads)) {
        setData({
          ...fetched,
          changes: fetched.changes ?? [],
          tasks: fetched.tasks ?? [],
        });
      }
    } catch {
      // Sin red o sin soporte: se queda lo que había.
    }
  }

  /** Marca leído hasta el último comentario que se vio; se descuenta de una vez. */
  async function markRead(thread: NotificationThread) {
    const current = data();
    if (!current || thread.unread === 0) return;
    setData({
      ...current,
      unread: current.unread - thread.unread,
      threads: current.threads.map((t) =>
        t.rootId === thread.rootId ? { ...t, unread: 0 } : t,
      ),
    });
    try {
      await api.markThreadRead(
        thread.documentId,
        thread.rootId,
        thread.lastCommentId,
      );
    } catch {
      await load();
    }
  }

  async function markChangeRead(change: NotificationChange) {
    const current = data();
    if (!current || !change.unread) return;
    setData({
      ...current,
      unread: current.unread - 1,
      changes: current.changes.map((c) =>
        c.documentId === change.documentId ? { ...c, unread: false } : c,
      ),
    });
    try {
      await api.markChangeRead(change.documentId, change.seq);
    } catch {
      await load();
    }
  }

  /** Ver una tarea es haber visto sus avisos. */
  async function markTaskRead(taskId: string) {
    const current = data();
    const seen = current?.tasks.filter(
      (notice) => notice.task.id === taskId && notice.unread > 0,
    );
    if (!current || !seen?.length) return;
    setData({
      ...current,
      unread: current.unread - seen.reduce((total, n) => total + n.unread, 0),
      tasks: current.tasks.map((n) =>
        n.task.id === taskId ? { ...n, unread: 0 } : n,
      ),
    });
    try {
      await Promise.all(
        seen.map((n) => api.markTaskNoticeRead(taskId, n.kind, n.seq)),
      );
    } catch {
      await load();
    }
  }

  async function markAll() {
    try {
      await api.markAllRead();
    } finally {
      await load();
    }
  }

  return {
    data,
    load,
    markRead,
    markChangeRead,
    markTaskRead,
    markAll,
    reset: () => setData(null),
  };
}
