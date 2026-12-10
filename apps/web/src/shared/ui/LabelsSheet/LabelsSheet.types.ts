import type { CatalogLabel, LabelGroup } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';

/** Resuelve con la lista completa de ids que queda, o sin resultado si se cierra sin guardar. */
export type LabelsSheetProps = SheetLayerProps<string[]> & {
  /** «Documentos», «Presentaciones», «Tareas»: lo que se etiqueta. */
  kicker: string;
  /** El título de lo que se etiqueta; sin él, el título es solo «Etiquetas». */
  subject?: string;
  /** El catálogo. */
  labels: CatalogLabel[];
  /** Sus grupos. */
  groups: LabelGroup[];
  /** Los ids que lleva ahora. */
  current: string[];
};
