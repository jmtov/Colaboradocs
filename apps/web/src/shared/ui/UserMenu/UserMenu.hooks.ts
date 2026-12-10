import {
  openAfterMenuCloses,
  toggleMenuBelow,
  useOverlay,
  useReview,
} from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { navigate, settingsPath } from '@/shared/router/router';
import HowToSheet from '@/shared/ui/HowToReview/components/HowToSheet/HowToSheet';

/** Estado y acciones del menú de la sesión. Las refs las asigna el .tsx. */
export function useUserMenu() {
  const review = useReview();
  const overlay = useOverlay();
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  function toggle() {
    toggleMenuBelow(refs.trigger, refs.menu);
  }

  function onToggle(event: ToggleEvent) {
    setOpen(event.newState === 'open');
    // La imagen de perfil se pide al abrir el menú por primera vez (el store no la repite).
    if (event.newState === 'open') void review.avatar.load();
  }

  /** Va a Configuración con el menú ya cerrado. */
  function goToSettings() {
    openAfterMenuCloses(refs.menu, () => navigate(settingsPath('profile')));
  }

  /** Hace una acción de la página con el menú ya cerrado (imprimir abre un diálogo del navegador). */
  function run(action: () => void) {
    openAfterMenuCloses(refs.menu, action);
  }

  function openHowTo() {
    openAfterMenuCloses(refs.menu, () => {
      // Sin duplicar: si ya hay una hoja abierta (la guía de la página, por ejemplo), no se abre otra.
      if (!overlay.isOpen()) void overlay.sheet(HowToSheet, {});
    });
  }

  function logout() {
    refs.menu.hidePopover();
    review.logout();
  }

  return {
    refs,
    open,
    me,
    avatar: review.avatar.url,
    onToggle,
    toggle,
    openHowTo,
    goToSettings,
    run,
    logout,
  };
}
