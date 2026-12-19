import type { DeckListItem } from '@colaboradocs/deck-core';
import { matchesQuery } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createEffect, createMemo, createSignal, onMount } from 'solid-js';
import DeckFormSheet from '@/deck/components/DeckFormSheet/DeckFormSheet';
import LabelFiltersSheet from '../LabelFiltersSheet/LabelFiltersSheet';

/** Estado y acciones del tab de presentaciones: la búsqueda, el filtro por etiqueta y crear una nueva. */
export function useDecksTab(decks: () => DeckListItem[]) {
  const review = useReview();
  const overlay = useOverlay();
  const [query, setQuery] = createSignal('');
  const [labelId, setLabelId] = createSignal<string | null>(null);
  // Las etiquetas se piden al entrar (casi no cambian).
  onMount(() => void review.labels.load());
  // Si la etiqueta filtrada se borró del catálogo, el filtro se suelta.
  createEffect(() => {
    const current = labelId();
    const catalog = review.labels.labels();
    if (
      current &&
      catalog.length > 0 &&
      !catalog.some((l) => l.id === current)
    ) {
      setLabelId(null);
    }
  });
  const visible = createMemo(() =>
    decks().filter(
      (deck) =>
        (!labelId() || deck.labels.some((label) => label.id === labelId())) &&
        matchesQuery(query(), [
          deck.title,
          ...deck.labels.map((label) => label.name),
        ]),
    ),
  );

  return {
    query,
    setQuery,
    visible,
    labels: review.labels.labels,
    activeLabel: (): string | null =>
      review.labels.labels().find((item) => item.id === labelId())?.name ??
      null,
    openFilters: async () => {
      const chosen = await overlay.sheet(LabelFiltersSheet, {
        kicker: 'Presentaciones',
        labelId: labelId(),
        labels: review.labels.labels(),
      });
      if (chosen) setLabelId(chosen.labelId);
    },
    clearFilters: () => setLabelId(null),
    clearFilter: () => {
      setQuery('');
      setLabelId(null);
    },
    openNewDeck: () => void overlay.sheet(DeckFormSheet, {}),
  };
}
