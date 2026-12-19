import { useOverlay } from '@enrique/ui';
import DownloadIcon from 'lucide-solid/icons/circle-arrow-down';
import RefreshIcon from 'lucide-solid/icons/refresh-cw';
import { createEffect, createSignal, untrack } from 'solid-js';
import { offline } from '@/shared/offline/offline';

/**
 * Avisa que hay una versión nueva con un snackbar que se queda hasta resolverse: «Actualizar»
 * (solo ícono) o cerrar. No la aplica sola: recargar puede cortar lo que se esté escribiendo, así
 * que lo decide la persona. Cerrarlo lo oculta hasta la próxima carga. Se llama bajo el `OverlayProvider`.
 */
export function useUpdateNotice(
  /** Hay una versión nueva guardada. Por omisión, lo que dice el kit. */
  available: () => boolean = () => offline.state.update,
  /** Pasa a la versión nueva y recarga la página. */
  apply: () => void = offline.apply,
) {
  const overlay = useOverlay();
  const [dismissed, setDismissed] = createSignal(false);

  createEffect(() => {
    if (!available() || dismissed()) return;
    untrack(() =>
      overlay.snackbar({
        key: 'update',
        message: 'Hay una versión nueva',
        detail: 'Actualiza para recargar la página.',
        icon: <DownloadIcon aria-hidden="true" />,
        action: {
          label: 'Actualizar',
          icon: <RefreshIcon aria-hidden="true" />,
          onClick: apply,
        },
        onDismiss: () => setDismissed(true),
      }),
    );
  });
}
