import type { NotificationThread } from '@colaboradocs/review-core';
import { ThreadSheet, useOverlay, useReview } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { navigate } from '@/shared/router/router';
import {
  listNotices,
  type Notice,
  type NoticeView,
  threadPath,
} from '../../notifications.utils';
import { useTaskOpener } from '../../taskOpener';

export function useNotificationsSheet(options: { close: () => void }) {
  const review = useReview();
  const overlay = useOverlay();
  const openTask = useTaskOpener();
  const list = (view: NoticeView) =>
    listNotices(
      review.notifications.data()?.threads ?? [],
      review.notifications.data()?.changes ?? [],
      review.notifications.data()?.tasks ?? [],
      view,
    );
  const hasUnread = () => list('unread').length > 0;
  // Se abre en lo que haya: sin nada nuevo, en los pendientes.
  const [view, setView] = createSignal<NoticeView>(
    hasUnread() ? 'unread' : 'open',
  );

  function openThread(thread: NotificationThread) {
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
  }

  return {
    view,
    setView,
    hasUnread,
    notices: () => list(view()),
    markAll: () => void review.notifications.markAll(),
    open({ source }: Notice) {
      options.close();
      if ('thread' in source) return openThread(source.thread);
      // El detalle de la tarea se abre encima de la página en que se esté.
      if ('task' in source) return openTask(source.task.task);
      void review.notifications.markChangeRead(source.change);
      navigate(threadPath(source.change.documentId));
    },
  };
}
