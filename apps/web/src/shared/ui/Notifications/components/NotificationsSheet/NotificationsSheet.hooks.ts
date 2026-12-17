import type { NotificationThread } from '@colaboradocs/review-core';
import {
  formatRelativeTime,
  ThreadSheet,
  useOverlay,
  useReview,
} from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { navigate } from '@/shared/router/router';
import { threadPath } from '../../notifications.utils';

export function useNotificationsSheet(options: { close: () => void }) {
  const review = useReview();
  const overlay = useOverlay();
  const all = () => review.notifications.data()?.threads ?? [];
  const hasUnread = () => all().some((thread) => thread.unread > 0);
  // Se abre en lo que haya: sin nada nuevo, en los pendientes.
  const [view, setView] = createSignal<'unread' | 'open'>(
    hasUnread() ? 'unread' : 'open',
  );

  return {
    view,
    setView,
    hasUnread,
    threads: () =>
      all().filter((thread) =>
        view() === 'unread' ? thread.unread > 0 : !thread.resolved,
      ),
    when: (at: string) => formatRelativeTime(at, Date.now()),
    markAll: () => void review.notifications.markAll(),
    open(thread: NotificationThread) {
      options.close();
      const path = threadPath(thread.documentId);
      if (window.location.pathname !== path) navigate(path);
      // Las presentaciones muestran sus comentarios en su propia página.
      if (thread.documentId.startsWith('deck:')) return;
      document
        .querySelector(`[data-block-id="${thread.blockId}"]`)
        ?.scrollIntoView({ block: 'center' });
      // La hoja del hilo sirve aunque el párrafo ya no exista: lleva su extracto.
      void overlay.sheet(ThreadSheet, {
        blockId: thread.blockId,
        blockText: thread.blockExcerpt,
      });
    },
  };
}
