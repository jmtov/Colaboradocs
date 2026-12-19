/** Valores por omisión del motor del deck. */
export const ENGINE_DEFAULTS = {
  themeKey: 'deck-theme',
  topZone: 96,
  idleMs: 3500,
  countdownMaxHours: 24,
} as const;

/** Teclas de cada acción (`KeyboardEvent.key`). */
export const ENGINE_KEYS = {
  next: ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'],
  prev: ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'],
  first: ['Home'],
  last: ['End'],
  theme: ['t', 'T'],
  fullscreen: ['f', 'F'],
} as const;

/** Un clic en estos elementos no pasa de slide. */
export const CLICK_IGNORE_SELECTOR = 'a, button, input, textarea, select, kbd';

/** Teclado: dentro de estos elementos las teclas son del texto, no del deck. */
export const KEY_IGNORE_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

/** El clic en el cuarto izquierdo de la raíz vuelve; en el resto avanza. */
export const PREV_ZONE_FRACTION = 0.25;

/** Si el carril no llega a la slide pedida en este tiempo (el usuario lo interrumpió), se recalcula desde el scroll. */
export const SCROLL_SETTLE_MS = 1200;

/** Marquee: velocidad del deslizamiento y pausa entre vueltas. */
export const MARQUEE_PX_PER_S = 40;
export const MARQUEE_PAUSE_MS = 1000;

/** Virtualización: las slides a esta distancia (o menos) de la actual llevan contenido; las demás son huecos. */
export const VIRTUAL_WINDOW = 1;
