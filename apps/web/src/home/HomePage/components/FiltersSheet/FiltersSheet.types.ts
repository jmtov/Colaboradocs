import type { CatalogLabel, DocumentKind } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';

/** Lo que elige la hoja: el tipo de documento, la etiqueta (`null`, todos) y si solo los que están descargados. */
export type DocumentFilters = {
  kind: DocumentKind | null;
  labelId: string | null;
  downloaded: boolean;
};

export type FiltersSheetProps = SheetLayerProps<DocumentFilters> & {
  /** Los filtros que están aplicados ahora. */
  kind: DocumentKind | null;
  labelId: string | null;
  downloaded: boolean;
  /** Cuántos documentos están descargados; con ninguno (y sin el filtro puesto) no se ofrece. */
  downloadedCount: number;
  /** Los tipos que hay y cuántos documentos de cada uno. */
  kinds: { kind: DocumentKind; title: string; count: number }[];
  /** Las etiquetas que se pueden elegir; sin ninguna, no se muestra ese grupo. */
  labels: CatalogLabel[];
};
