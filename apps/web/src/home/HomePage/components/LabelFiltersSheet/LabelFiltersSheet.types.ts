import type { CatalogLabel } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';

/** Lo que elige la hoja: la etiqueta a mostrar (`null`, todas). */
export type LabelFilter = { labelId: string | null };

export type LabelFiltersSheetProps = SheetLayerProps<LabelFilter> & {
  /** «Presentaciones»: la lista que se filtra. */
  kicker: string;
  /** El filtro que está aplicado ahora. */
  labelId: string | null;
  /** Las etiquetas que se pueden elegir. */
  labels: CatalogLabel[];
};
