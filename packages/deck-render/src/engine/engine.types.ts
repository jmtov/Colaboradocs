import type { ColorMode } from '@colaboradocs/deck-core';

/** Cambios que el editor pide ver sobre la slide actual (la galería de variantes). `reset` los deshace. */
export interface PreviewChange {
  reset?: boolean;
  tone?: 'default' | 'accent' | 'inverse';
  density?: 'compact' | 'normal' | 'spacious';
  titleSize?: 'xl' | 'lg' | 'md' | 'sm';
  /** Índice de la categoría (desde 0) o `null` para quitarla. */
  category?: number | null;
}

export interface DeckEngineOptions {
  /** Slide en la que arranca (desde 0). */
  initialIndex?: number;
  /** Vista previa del editor: las celdas avisan de los clics y la navegación por clic se apaga. */
  preview?: boolean;
  /**
   * Solo las slides cercanas a la actual (`VIRTUAL_WINDOW`) llevan contenido; las demás son la misma
   * `<section>` vacía (`data-lazy`, `aria-hidden`) y se rellenan al acercarse. Al imprimir se rellenan todas.
   * Por omisión no (un documento suelto no lo necesita).
   */
  virtualize?: boolean;
  /** Modo del tema (`light`/`dark`): el botón de tema alterna contra el otro. */
  baseMode?: ColorMode;
  themeToggle?: boolean;
  /** Clave donde se guarda el modo elegido (`localStorage`). */
  themeKey?: string;
  /** Alto (px, desde el borde superior de la raíz) en que el puntero muestra los controles. */
  topZone?: number;
  idleMs?: number;
  /** Una cuenta regresiva que falta más de estas horas queda oculta (salvo en la vista previa). */
  countdownMaxHours?: number;
  /** Cambió la slide actual (por el dedo, el teclado, un botón o `go`). No avisa de la de arranque. */
  onSlide?: (index: number) => void;
  /** Vista previa: se pulsó el bloque `blockIndex`. */
  onBlock?: (blockIndex: number) => void;
  /** Vista previa: se pulsó el «+» de una celda libre. */
  onAdd?: (cell: { col: number; row: number }) => void;
  /** Vista previa: se pulsó «eliminar» en el bloque `blockIndex`. */
  onDelete?: (blockIndex: number) => void;
  /** Vista previa: el puntero está sobre el bloque (o ninguno: `null`). */
  onHover?: (blockIndex: number | null) => void;
}

export interface DeckEngine {
  /** Lleva el carril a la slide `index` (se limita al rango). `instant`: sin animación. */
  go(index: number, opts?: { instant?: boolean }): void;
  /** Slide actual, desde 0. */
  index(): number;
  count(): number;
  /** Cambia el HTML de una slide sin recargar el deck (la animación de entrada no se repite). */
  replaceSlide(index: number, html: string): void;
  /** Vuelve a leer las slides del DOM, por si quien monta el deck las cambió por su cuenta. */
  refresh(): void;
  /** Vista previa: dibuja los bordes de las celdas. */
  setCells(on: boolean): void;
  /** Vista previa: resalta el bloque `blockIndex` de la slide actual (o ninguno). */
  highlight(blockIndex: number | null): void;
  setPreview(change: PreviewChange): void;
  toggleTheme(): void;
  /** Quita todo lo que el motor registró: eventos, observadores, temporizadores. */
  destroy(): void;
}
