import { useReview, useSnackbar } from '@colaboradocs/review-ui';
import { createEffect } from 'solid-js';

/** Las acciones de la bandeja de lo que no se envió; se cierra sola cuando no queda nada. */
export function useSyncSheet(close: () => void) {
  const review = useReview();
  const snackbar = useSnackbar();

  createEffect(() => {
    if (review.sync.entries().length === 0) close();
  });

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      snackbar.success('Texto copiado');
    } catch {
      snackbar.error('No se pudo copiar el texto.');
    }
  }

  return {
    stuck: review.sync.stuck,
    waiting: review.sync.waiting,
    retry: (id: string) => void review.sync.retry(id),
    keepMine: (id: string) => void review.sync.keepMine(id),
    discard: (id: string) => void review.sync.discard(id),
    copyText,
  };
}
