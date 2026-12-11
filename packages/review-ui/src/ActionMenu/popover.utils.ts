import { isPopoverOpen } from './popover.polyfill';

/** Lo mínimo de un elemento `popover` que usamos (y que se puede simular en pruebas). */
export type PopoverLike = {
  matches(selector: string): boolean;
  hidePopover(): void;
  addEventListener(
    type: 'toggle',
    listener: () => void,
    options: { once: boolean },
  ): void;
};

/** Si el menú no avisa que cerró en este tiempo, se abre la hoja igual. */
export const MENU_CLOSE_TIMEOUT_MS = 250;

/**
 * Cierra el menú y, cuando ya terminó de cerrarse, ejecuta `open` (abrir una
 * hoja modal). Abrir un `<dialog>` modal en el mismo instante en que un popover
 * se está cerrando es frágil en algunos navegadores: la hoja puede quedar sin
 * contenido. Se espera al evento `toggle` del menú; si un navegador no lo envía,
 * a los 250 ms se abre igual (mejor tarde que nunca). `open` corre una sola vez.
 */
export function openAfterMenuCloses(menu: PopoverLike, open: () => void) {
  if (!isPopoverOpen(menu as unknown as HTMLElement)) {
    open();
    return;
  }

  let done = false;
  const openOnce = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    open();
  };
  const timer = setTimeout(openOnce, MENU_CLOSE_TIMEOUT_MS);
  menu.addEventListener('toggle', openOnce, { once: true });
  menu.hidePopover();
}

/** Separación entre el botón y el menú, en px. */
const MENU_GAP_PX = 6;
/** Aire mínimo entre el menú y el borde de la pantalla, en px. */
const MENU_EDGE_PX = 8;

/**
 * Dónde queda el borde izquierdo de un menú de ancho `width` que se alinea con el borde
 * derecho `anchorRight` de su botón: ese, salvo que se salga de la pantalla (menos de
 * `edge` a la izquierda o a la derecha), y entonces el más cercano que cabe.
 */
export function menuLeft(
  anchorRight: number,
  width: number,
  viewport: number,
  edge = MENU_EDGE_PX,
): number {
  const left = anchorRight - width;
  return Math.max(edge, Math.min(left, viewport - width - edge));
}

/** ¿El navegador sabe colgar un elemento de otro con CSS (`position-area`)? Chrome, Edge, Safari 26+ y Firefox recientes. */
export function supportsAnchorPositioning(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    CSS.supports('position-area', 'bottom span-left')
  );
}

let anchorCount = 0;
/** El nombre de ancla de cada botón: único, para que dos menús abiertos no compitan por el mismo. */
const anchorNames = new WeakMap<HTMLElement, string>();

/**
 * Abre o cierra un menú `popover` bajo su botón, alineado a la derecha del botón y sin
 * cortarse nunca. Con anclaje CSS (`MenuPanel.module.css`: `position-area` y, si abajo no cabe,
 * `flip-block`) el navegador lo coloca solo; sin él, se ubica a mano y no se sale de la pantalla
 * a los lados (en un teléfono, un menú ancho con el botón en el borde derecho quedaba cortado).
 */
export function toggleMenuBelow(trigger: HTMLElement, menu: HTMLElement) {
  if (isPopoverOpen(menu)) {
    menu.hidePopover();
    return;
  }
  if (supportsAnchorPositioning()) {
    let name = anchorNames.get(trigger);
    if (!name) {
      name = `--menu-anchor-${anchorCount++}`;
      anchorNames.set(trigger, name);
      trigger.style.setProperty('anchor-name', name);
    }
    menu.style.setProperty('position-anchor', name);
    menu.dataset.anchored = '';
    menu.showPopover();
    return;
  }
  const rect = trigger.getBoundingClientRect();
  menu.style.top = `${rect.bottom + MENU_GAP_PX}px`;
  menu.style.right = 'auto';
  menu.style.maxWidth = `calc(100vw - ${MENU_EDGE_PX * 2}px)`;
  menu.showPopover();
  const viewport = document.documentElement.clientWidth;
  menu.style.left = `${menuLeft(rect.right, menu.offsetWidth, viewport)}px`;
}
