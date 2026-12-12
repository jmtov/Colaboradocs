import { useOverlay, useReview, useSnackbar } from '@colaboradocs/review-ui';
import { createEffect, on } from 'solid-js';
import SyncSheet from '@/app/SyncSheet/SyncSheet';

/** Lo que se hizo sin red y no se envió: cuántos esperan, cuántos no se pudieron enviar, y abrir la bandeja. */
export function useSyncNotice() {
  const review = useReview();
  const overlay = useOverlay();
  const snackbar = useSnackbar();
  const stuck = () => review.sync.stuck().length;
  const waiting = () => review.sync.waiting().length;

  // Un cambio nuevo que el servidor no aceptó se avisa una vez; los de antes ya están a la vista en el aviso.
  createEffect(
    on(stuck, (count, before) => {
      if (before !== undefined && count > before) {
        snackbar.error('Un cambio no se pudo sincronizar. Revísalo arriba.');
      }
    }),
  );

  function open() {
    // Sin duplicar: si ya hay una hoja abierta, no se abre otra encima.
    if (!overlay.isOpen()) void overlay.sheet(SyncSheet, {});
  }

  return { stuck, waiting, open };
}
