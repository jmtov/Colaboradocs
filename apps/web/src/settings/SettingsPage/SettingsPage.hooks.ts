import { useReview } from '@colaboradocs/review-ui';
import type { SettingsPageName } from '@/shared/router/router';
import { ADMIN_ONLY_PAGES } from './SettingsPage.constants';

/** Quién mira Configuración: el perfil es de todas las personas; personas y roles de etiqueta, solo de admins. */
export function useSettingsPage(page: () => SettingsPageName) {
  const review = useReview();

  const isAdmin = () =>
    (review.snapshot()?.me ?? review.session()?.reviewer)?.isAdmin === true;

  return {
    isAdmin,
    /** ¿Puede ver esta sección? */
    allowed: () => isAdmin() || !ADMIN_ONLY_PAGES.includes(page()),
    offline: () => review.status() === 'error',
  };
}
