import { esc } from '../html.utils';
import { STRINGS_ES, type Strings } from '../strings.constants';

export interface DeckRootOptions {
  strings?: Partial<Strings>;
  /** Vista previa del editor: sin zonas de clic para pasar de slide. */
  preview?: boolean;
  /** Muestra el botón de tema (por omisión sí). */
  themeToggle?: boolean;
}

/**
 * El contenedor del deck: la raíz `.deck-root` con el carril de slides, la barra de progreso, el contador
 * y los controles. Es lo que `createDeckEngine` espera. Sirve para el documento autónomo y para montar el
 * deck inline en una página (el alto y el ancho los pone quien lo contiene: la raíz llena su padre).
 * `slides` viene de `renderSlides`.
 */
export function deckRootHtml(
  slides: string[],
  options: DeckRootOptions = {},
): string {
  const strings: Strings = { ...STRINGS_ES, ...options.strings };
  const toggle =
    options.themeToggle === false
      ? ''
      : `<button class="themebtn deck-theme" type="button" aria-label="${esc(strings.themeAria)}"><kbd>T</kbd> ${esc(strings.theme)}</button>`;
  const nav = options.preview
    ? ''
    : `<nav class="nav" aria-label="${esc(strings.navAria)}"><button class="deck-prev" type="button" aria-label="${esc(strings.previous)}"></button><button class="deck-next" type="button" aria-label="${esc(strings.next)}"></button></nav>`;
  return `<div class="deck-root" tabindex="0"${options.preview ? ' data-preview' : ''}>
<div class="progress"><i class="deck-bar"></i></div>
<div class="deck-track">
${slides.join('\n')}
</div>
${nav}
<div class="controls"><span><kbd>←</kbd> <kbd>→</kbd> ${esc(strings.navigate)}</span><span><kbd>F</kbd> ${esc(strings.fullscreen)}</span>${toggle}</div>
<div class="hud"><span class="deck-counter">01 / ${String(slides.length).padStart(2, '0')}</span></div>
</div>`;
}
