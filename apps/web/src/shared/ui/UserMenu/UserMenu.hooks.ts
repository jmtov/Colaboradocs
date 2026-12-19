import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { navigate, settingsPath } from '@/shared/router/router';
import HowToSheet from '@/shared/ui/HowToReview/components/HowToSheet/HowToSheet';

/** Estado y acciones del menú de la sesión. */
export function useUserMenu() {
  const review = useReview();
  const overlay = useOverlay();

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  function openHowTo() {
    // Sin duplicar: si ya hay una hoja abierta (la guía de la página, por ejemplo), no se abre otra.
    if (!overlay.isOpen()) void overlay.sheet(HowToSheet, {});
  }

  return {
    me,
    avatar: review.avatar.url,
    /** La imagen de perfil es el botón del menú: se pide al montarlo (el store no la repite). */
    loadAvatar: () => void review.avatar.load(),
    openHowTo,
    goToSettings: () => navigate(settingsPath('profile')),
    logout: () => review.logout(),
  };
}
