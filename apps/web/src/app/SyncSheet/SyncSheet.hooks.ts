import {
  ConfirmSheet,
  useOverlay,
  useReview,
  useSnackbar,
} from '@colaboradocs/review-ui';
import { createEffect } from 'solid-js';

/** Las acciones de la bandeja de lo que no se envió; se cierra sola cuando no queda nada. */
export function useSyncSheet(close: () => void) {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();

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
    /** Lo que se trabó se descarta con confirmación: es lo que la persona escribió. */
    async discard(id: string, confirm: boolean) {
      if (confirm) {
        const accepted = await overlay.sheet(ConfirmSheet, {
          title: '¿Descartar este cambio?',
          message:
            'Se borra tu cambio y no se envía. Lo que escribiste se pierde.',
          confirmLabel: 'Descartar',
          danger: true,
        });
        if (accepted !== true) return;
      }
      void review.sync.discard(id);
    },
    copyText,
  };
}
