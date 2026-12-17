import type {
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
      if (Array.isArray(fetched.threads)) setData(fetched);
    } catch {
      // Sin red o sin soporte: se queda lo que había.
    }
  }

  /** Marca leído hasta el último comentario que se vio; se descuenta de una vez. */
  async function markRead(thread: NotificationThread) {
    const current = data();
    if (!current || thread.unread === 0) return;
    setData({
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

  async function markAll() {
    try {
      await api.markAllRead();
    } finally {
      await load();
    }
  }

  return { data, load, markRead, markAll, reset: () => setData(null) };
}
