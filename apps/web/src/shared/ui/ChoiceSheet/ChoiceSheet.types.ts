import type { SheetLayerProps } from '@colaboradocs/review-ui';

export type Choice = {
  id: string;
  label: string;
  /** Una línea chica a la derecha (el municipio de una persona, por ejemplo). */
  hint?: string;
};

/** Resuelve con `{ id }` (`null` si se elige la opción de «ninguno»), o sin resultado si se cierra sin elegir. */
export type ChoiceSheetProps = SheetLayerProps<{ id: string | null }> & {
  kicker: string;
  title: string;
  options: Choice[];
  /** El id elegido ahora; `null` es la opción de «ninguno». */
  current: string | null;
  /** Si se da, la primera opción («Nadie», «Ninguno») elige `null`. */
  noneLabel?: string;
  /** El buscador aparece con más opciones que esto (por omisión 5, ver DESIGN.md). */
  searchAbove?: number;
  placeholder?: string;
};
