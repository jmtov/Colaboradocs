import type { NotificationThread } from '@colaboradocs/review-core';
import {
  type NoticeSource,
  ThreadSheet,
  useReview,
} from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { navigate } from '@/shared/router/router';
import { threadPath } from './notifications.utils';
import { useTaskOpener } from './taskOpener';

/** Cómo abrir lo que dice un aviso: el hilo en su documento, la tarea o el documento publicado. Se llama al montar (usa contexto). */
export function useNoticeOpener() {
  const review = useReview();
  const overlay = useOverlay();
  const openTask = useTaskOpener();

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

  return (source: NoticeSource) => {
    if ('thread' in source) return openThread(source.thread);
    // El detalle de la tarea se abre encima de la página en que se esté.
    if ('task' in source) return openTask(source.task.task);
    void review.notifications.markChangeRead(source.change);
    navigate(threadPath(source.change.documentId));
  };
}
