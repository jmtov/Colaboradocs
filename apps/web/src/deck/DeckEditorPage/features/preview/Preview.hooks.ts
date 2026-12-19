import type { Deck, Slide, Theme } from '@colaboradocs/deck-core';
import { createEffect, createSignal, untrack } from 'solid-js';
import type { DeckHandle } from '@/deck/Deck/Deck';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import { diffSlides } from '@/deck/DeckEditorPage/features/deck/deck.utils';
import type { DeckFiles } from '@/deck/DeckPage/deck.utils';
import { useToolSheets } from '../toolbar/ToolSheets.hooks';
import { viewStore } from './view.store';

/** Con qué arranca el `<Deck>` de la vista previa; lo demás llega por su manejador. */
interface InitialDeck {
  deck: Deck;
  theme: Theme;
  files: DeckFiles;
  index: number;
}

/** El deck del editor con las slides de la vista previa (copia: el motor no ve el store). */
const snapshot = (slides: Slide[]): Deck => ({
  ...JSON.parse(JSON.stringify(deckStore.deck)),
  slides,
});

/**
 * Mantiene la vista previa: reemplaza solo las slides que cambian (sin repetir las animaciones de
 * entrada) y vuelve a montar todo si cambia el tema, la variante o la estructura. Sigue la slide que el
 * deck muestra y lleva el deck a la que se elige en la lista.
 */
export function usePreview() {
  // Pulsar un bloque o un «+» de la vista previa abre los campos para editarlo.
  const tools = useToolSheets();
  const [handle, setHandle] = createSignal<DeckHandle>();
  const [initial, setInitial] = createSignal<InitialDeck>();
  const [error, setError] = createSignal<string>();
  let lastSlides: Slide[] | undefined;
  let lastKey = '';

  createEffect(() => {
    const slides = deckStore.previewSlides();
    const theme = deckStore.theme();
    const key = JSON.stringify([
      deckStore.deck.theme,
      deckStore.deck.variant,
      deckStore.deck.style,
      deckStore.deck.engine,
      theme?.id,
    ]);
    const deck = handle();
    if (!theme) return;
    const index = untrack(deckStore.slideIndex);
    const files = untrack(deckStore.files);
    if (!deck) {
      // El `<Deck>` aún no existe: arranca con lo de ahora y se marca como dibujado.
      if (!initial())
        setInitial({ deck: snapshot(slides), theme, files, index });
      lastSlides = slides;
      lastKey = key;
      return;
    }
    // Sin deck dibujado (el primer intento falló) o con otra estructura: se monta de nuevo.
    const diff =
      lastSlides && key === lastKey && deck.index() >= 0
        ? diffSlides(lastSlides, slides)
        : ({ mode: 'rebuild' } as const);
    let drawn = true;
    if (diff.mode === 'rebuild')
      drawn = deck.rebuild({ deck: snapshot(slides), theme, files }, index);
    else if (diff.mode === 'replace')
      drawn = deck.replaceSlides(snapshot(slides), diff.indexes);
    if (!drawn) return;
    lastSlides = slides;
    lastKey = key;
  });

  // «Ver celdas» y el bloque señalado en la lista (se resalta en la vista previa).
  createEffect(() => handle()?.setCells(viewStore.showCells()));
  createEffect(() => handle()?.highlight(viewStore.hoverBlock()));

  // La lista de slides lleva el deck a la slide elegida (si ya está ahí, no se toca el carril).
  createEffect(() => {
    const index = deckStore.slideIndex();
    const deck = handle();
    if (deck && deck.index() >= 0 && deck.index() !== index) deck.go(index);
  });

  return {
    initial,
    setHandle,
    error,
    setError,
    onSlide: (index: number) => {
      if (index !== deckStore.slideIndex()) deckStore.select(index);
    },
    onBlock: (block: number) => {
      viewStore.requestOpen(deckStore.slideIndex(), block);
      tools.openFields();
    },
    onAdd: ({ col, row }: { col: number; row: number }) => {
      viewStore.requestAdd(deckStore.slideIndex(), col, row);
      tools.openFields();
    },
    onDelete: (block: number) =>
      deckStore.remove(['slides', deckStore.slideIndex(), 'body', block]),
    onHover: (block: number | null) => viewStore.setHoverBlock(block),
  };
}
