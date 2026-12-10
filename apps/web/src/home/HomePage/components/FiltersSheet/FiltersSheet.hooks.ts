import { createSignal } from 'solid-js';
import type { DocumentFilters, FiltersSheetProps } from './FiltersSheet.types';

/** Lo elegido en la hoja (parte de lo que ya estaba aplicado) y cómo terminarla. */
export function useFiltersSheet(props: FiltersSheetProps) {
  const [kind, setKind] = createSignal(props.kind);
  const [labelId, setLabelId] = createSignal(props.labelId);
  const done = (filters: DocumentFilters) => props.close(filters);

  return {
    kind,
    setKind,
    labelId,
    setLabelId,
    apply: () => done({ kind: kind(), labelId: labelId() }),
    clear: () => done({ kind: null, labelId: null }),
  };
}
