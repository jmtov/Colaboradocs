import { useOverlay, useReview, useSnackbar } from '@colaboradocs/review-ui';
import { createEffect, on } from 'solid-js';
import SyncSheet from '@/app/SyncSheet/SyncSheet';
import { noticeHidden } from '@/shared/offline/OfflineNotice/OfflineNotice.hooks';

/** Lo que dice la barra de estado de arriba: la copia con la que se responde sin red y lo que no está en el servidor. */
export function useStatusBar(savedAt?: () => number | null) {
  const review = useReview();
  const overlay = useOverlay();
  const snackbar = useSnackbar();
  const stuck = () => review.sync.stuck().length;
  const waiting = () => review.sync.waiting().length;

  /** Cuándo se guardó la copia que se muestra; null si todo viene del servidor (o una pantalla que no cargó pide callar el aviso). */
  const copySavedAt = () =>
    noticeHidden() ? null : (savedAt ?? review.copySavedAt)();

  // Un cambio nuevo que el servidor no aceptó se avisa una vez; los de antes ya están a la vista en la barra.
  createEffect(
    on(stuck, (count, before) => {
      if (before !== undefined && count > before) {
        snackbar.error('Un cambio no se pudo sincronizar. Revísalo arriba.');
      }
    }),
  );

  function openChanges() {
    // Sin duplicar: si ya hay una hoja abierta, no se abre otra encima.
    if (!overlay.isOpen()) void overlay.sheet(SyncSheet, {});
  }

  return {
    copySavedAt,
    stuck,
    waiting,
    openChanges,
    /** Intenta enviar ahora lo que espera (lo que se trabó por un rechazo no se reintenta solo). */
    syncNow: () => void review.sync.flush(),
  };
}
