import { useNotify, useReview } from '@colaboradocs/review-ui';
import { onCleanup } from 'solid-js';
import { useNoticeOpener } from './useNoticeOpener';

/** Más que un aviso común: da tiempo de leerlo y decidir si se abre. */
const NOTICE_MS = 10_000;

/** No pinta nada: da un aviso breve por cada notificación que llega, y tocarlo abre lo que dice. */
export default function NoticeToasts() {
  const review = useReview();
  const notify = useNotify();
  const open = useNoticeOpener();
  onCleanup(
    review.notifications.onFresh(({ message, source }) =>
      notify.show(message, {
        durationMs: NOTICE_MS,
        onClick: () => open(source),
      }),
    ),
  );
  return null;
}
