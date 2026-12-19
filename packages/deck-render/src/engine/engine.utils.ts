import type { ColorMode } from '@colaboradocs/deck-core';
import { ENGINE_KEYS, PREV_ZONE_FRACTION } from './engine.constants';

/** Mantiene el índice dentro de [0, total - 1]; con `total` 0 devuelve 0. */
export function clampIndex(index: number, total: number): number {
  if (total <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), total - 1);
}

/** Slide visible según el desplazamiento horizontal del carril; con ancho 0 devuelve 0. */
export function indexFromScroll(
  scrollLeft: number,
  width: number,
  total: number,
): number {
  if (width <= 0) return 0;
  return clampIndex(Math.round(scrollLeft / width), total);
}

/** ¿La slide `index` cae en la ventana de `size` slides a cada lado de la actual (`current`)? */
export function isInWindow(
  index: number,
  current: number,
  size: number,
): boolean {
  return Math.abs(index - current) <= size;
}

/** Los índices con contenido cuando la actual es `current`: `current ± size`, sin salir de [0, total - 1]. */
export function windowIndexes(
  current: number,
  total: number,
  size: number,
): number[] {
  if (total <= 0) return [];
  const center = clampIndex(current, total);
  const from = Math.max(center - Math.max(size, 0), 0);
  const to = Math.min(center + Math.max(size, 0), total - 1);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** Dónde queda el borde izquierdo de la slide `index` en el carril. */
export function scrollLeftFor(index: number, width: number, total: number) {
  return clampIndex(index, total) * width;
}

export type KeyAction =
  | 'next'
  | 'prev'
  | 'first'
  | 'last'
  | 'theme'
  | 'fullscreen';

/** Qué hace una tecla (`KeyboardEvent.key`), o `undefined` si el deck no la usa. */
export function keyAction(key: string): KeyAction | undefined {
  for (const action of Object.keys(ENGINE_KEYS) as KeyAction[]) {
    if ((ENGINE_KEYS[action] as readonly string[]).includes(key)) return action;
  }
  return undefined;
}

/** ¿El clic cae en el cuarto izquierdo de la raíz (vuelve) o en el resto (avanza)? */
export function isPrevZone(
  clientX: number,
  rootLeft: number,
  rootWidth: number,
): boolean {
  return clientX - rootLeft < rootWidth * PREV_ZONE_FRACTION;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** «02 / 12»: el contador del deck (`index` desde 0). */
export function counterText(index: number, total: number): string {
  return `${pad(index + 1)} / ${pad(total)}`;
}

/** Fracción de la barra de progreso que llena la slide `index` (desde 0). */
export function progressFraction(index: number, total: number): number {
  return total <= 0 ? 0 : (index + 1) / total;
}

/** El modo contrario al actual, para el botón de tema. */
export function otherMode(current: ColorMode): ColorMode {
  return current === 'dark' ? 'light' : 'dark';
}

/** Qué muestra una cuenta regresiva a `msLeft` ms de su fecha: oculta, o el tiempo en «HH:MM:SS». */
export function countdownDisplay(
  msLeft: number,
  maxHours: number,
  preview: boolean,
): { hidden: true } | { hidden: false; time: string } {
  if (Number.isNaN(msLeft) || msLeft <= 0) return { hidden: true };
  if (!preview && msLeft > maxHours * 3600 * 1000) return { hidden: true };
  const s = Math.floor(msLeft / 1000);
  return {
    hidden: false,
    time: `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`,
  };
}
