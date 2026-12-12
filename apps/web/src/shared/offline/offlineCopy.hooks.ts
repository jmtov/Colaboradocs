import type { Task } from '@colaboradocs/review-core';
import {
  type DownloadKind,
  useReview,
  useSnackbar,
} from '@colaboradocs/review-ui';
import { useOnline } from './online';

/**
 * «Disponible sin conexión» de un documento o una tarea: si ya se descargó, y bajarlo o quitarlo.
 * `id` y `info` llegan como accessors porque se leen al pulsar.
 */
export function useOfflineCopy(
  kind: DownloadKind,
  id: () => string,
  info: () => { title: string; task?: Task },
) {
  const review = useReview();
  const snackbar = useSnackbar();
  const online = useOnline();

  const downloaded = () => review.downloads.has(kind, id());
  const busy = () => review.downloads.busy(kind, id());

  async function toggle() {
    if (busy()) return;
    if (downloaded()) {
      await review.downloads.remove(kind, id());
      snackbar.success('Ya no está disponible sin conexión.');
      return;
    }
    if (!online()) {
      snackbar.error('Para descargarlo hace falta conexión.');
      return;
    }
    const result = await review.downloads.download(kind, id(), info());
    if (result.ok) snackbar.success('Disponible sin conexión.');
    else snackbar.error(result.message);
  }

  return {
    downloaded,
    busy,
    toggle,
    /** Lo que dice la acción según el estado. */
    label: () => {
      if (busy()) return 'Descargando…';
      return downloaded()
        ? 'Quitar de sin conexión'
        : 'Disponible sin conexión';
    },
  };
}
