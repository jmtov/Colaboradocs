import type { DeckListItem } from '@colaboradocs/deck-core';
import type {
  CatalogLabel,
  DocumentListItem,
  Pin,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createMemo, onMount } from 'solid-js';

/** Una tarjeta de «Fijados», ya con lo que muestra. */
export type PinnedItem =
  | { kind: 'document'; key: string; document: DocumentListItem }
  | { kind: 'deck'; key: string; deck: DeckListItem }
  | { kind: 'label'; key: string; label: CatalogLabel };

/**
 * Lo que la persona fijó, en el orden en que lo fijó (el más reciente primero). Cada fijado se completa con su
 * propia lista; si ya no está (archivado, borrado), se ignora.
 */
export function usePinnedSection(
  documents: () => DocumentListItem[],
  decks: () => DeckListItem[],
) {
  const review = useReview();
  onMount(() => {
    void review.pins.load();
    void review.labels.load();
  });

  const items = createMemo((): PinnedItem[] => {
    const found: PinnedItem[] = [];
    for (const pin of review.pins.pins() ?? []) {
      const item = resolve(pin, documents(), decks(), review.labels.labels());
      if (item) found.push(item);
    }
    return found;
  });

  return {
    items,
  };
}

function resolve(
  pin: Pin,
  documents: DocumentListItem[],
  decks: DeckListItem[],
  labels: CatalogLabel[],
): PinnedItem | undefined {
  const key = `${pin.kind}:${pin.id}`;
  if (pin.kind === 'document') {
    const document = documents.find((item) => item.id === pin.id);
    return document && { kind: 'document', key, document };
  }
  if (pin.kind === 'deck') {
    const deck = decks.find((item) => item.id === pin.id);
    return deck && { kind: 'deck', key, deck };
  }
  const label = labels.find((item) => item.id === pin.id);
  return label && { kind: 'label', key, label };
}
