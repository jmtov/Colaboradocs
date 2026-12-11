// Por debajo de esto es ruido (barra de URL), no un teclado.
const KEYBOARD_MIN_PX = 100;

type VisibleViewport = { height: number; scale: number };

/**
 * Alto del teclado en pantalla; 0 sin teclado. No mira `offsetTop`: iOS lo va
 * cambiando mientras anima, y la hoja saltaría con cada valor. `scale` evita
 * tomar un zoom con los dedos por un teclado.
 */
export function keyboardHeight(
  layoutHeight: number,
  visible: VisibleViewport,
): number {
  if (layoutHeight - visible.height * visible.scale <= KEYBOARD_MIN_PX)
    return 0;
  return Math.max(0, Math.round(layoutHeight - visible.height));
}

type Edges = { top: number; bottom: number };

/**
 * Cuánto desplazar `view` para que `target` se vea con `gap` de aire. Si no
 * cabe entero, manda su borde de arriba.
 */
export function scrollToReveal(
  target: Edges,
  view: Edges,
  gap: number,
): number {
  const above = target.top - (view.top + gap);
  if (above < 0) return above;
  const below = target.bottom - (view.bottom - gap);
  return below > 0 ? Math.min(below, above) : 0;
}
