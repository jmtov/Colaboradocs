import { createEffect } from 'solid-js';
import { pathname } from '@/shared/router/router';

/**
 * Cierra la hoja al cambiar de página (volver, publicar, «atrás» del navegador). Las hojas las monta el
 * `OverlayProvider`, no el editor: sin esto se quedan abiertas al salir.
 */
export function useCloseOnLeave(onClose: () => void) {
  const openedAt = pathname();
  createEffect(() => {
    if (pathname() !== openedAt) onClose();
  });
}
