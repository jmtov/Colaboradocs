// Avisos breves sobre el snackbar de @enrique/ui. Los repetidos (`key`) y el tope
// (`maxSnackbars`) los resuelve la biblioteca; aquí solo se traducen tonos y duraciones.
import type { OverlayApi } from '@enrique/ui';
import { NOTICE_MS } from './notify.constants';
import type { NoticeTone, Notifier } from './notify.types';

const SNACKBAR_TONE = {
  info: 'default',
  success: 'success',
  error: 'danger',
} as const;

export function createNotifier(
  overlay: Pick<OverlayApi, 'snackbar'>,
): Notifier {
  const show: Notifier['show'] = (message, options = {}) => {
    const tone: NoticeTone = options.tone ?? 'info';
    overlay.snackbar({
      // Mismo texto y tono: la biblioteca lo renueva en vez de apilarlo.
      key: `${tone}\u0000${message}`,
      message,
      tone: SNACKBAR_TONE[tone],
      durationMs: options.durationMs ?? NOTICE_MS[tone],
      onClick: options.onClick,
    });
  };

  return {
    show,
    success: (message) => show(message, { tone: 'success' }),
    error: (message) => show(message, { tone: 'error' }),
  };
}
