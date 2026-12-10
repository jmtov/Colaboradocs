import { matchesSearch } from '@colaboradocs/review-core';
import { createMemo, createSignal } from 'solid-js';
import type { ChoiceSheetProps } from './ChoiceSheet.types';

/** Cuántas opciones caben sin buscador. */
export const CHOICE_SEARCH_THRESHOLD = 5;

/** La búsqueda de la hoja. El umbral cuenta el total de opciones, no los resultados. */
export function useChoiceSheet(props: ChoiceSheetProps) {
  const [query, setQuery] = createSignal('');
  const searchable = () =>
    props.options.length > (props.searchAbove ?? CHOICE_SEARCH_THRESHOLD);
  const shown = createMemo(() =>
    props.options.filter((option) =>
      matchesSearch(`${option.label} ${option.hint ?? ''}`, query()),
    ),
  );
  return {
    query,
    setQuery,
    searchable,
    shown,
    /** La opción de «ninguno» sale mientras la búsqueda no deje fuera a su rótulo. */
    showNone: () =>
      props.noneLabel !== undefined && matchesSearch(props.noneLabel, query()),
    choose: (id: string | null) => props.close({ id }),
  };
}
