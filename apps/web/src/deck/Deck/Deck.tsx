import type { Deck as DeckData, Theme } from '@colaboradocs/deck-core';
import {
  createDeckEngine,
  type DeckEngine,
  type PreviewChange,
} from '@colaboradocs/deck-render';
import { onCleanup, onMount, untrack } from 'solid-js';
import type { DeckFiles } from '@/deck/DeckPage/deck.utils';
import styles from './Deck.module.css';
import { buildDeckMarkup, buildSlideHtml } from './deck.utils';

/** Con qué se dibuja el deck. */
export interface DeckInput {
  deck: DeckData;
  theme: Theme;
  files: DeckFiles;
}

/** Cómo se maneja un `<Deck>` desde fuera, sin mensajes. Los métodos no hacen nada mientras no hay deck montado. */
export interface DeckHandle {
  /** Lleva el carril a la slide `index` (desde 0). */
  go(index: number, opts?: { instant?: boolean }): void;
  /** Slide actual (desde 0); `-1` si no hay deck montado. */
  index(): number;
  /** Reemplaza el HTML de esas slides con las de `deck`, sin repetir la animación de entrada. `false` si no se pudo dibujar (se avisa por `onError`). */
  replaceSlides(deck: DeckData, indexes: number[]): boolean;
  /** Vuelve a montar todo (tema, variante o estructura distintos). Sigue en la slide actual salvo que se diga otra. `false` si no se pudo dibujar: se queda lo que había. */
  rebuild(input: DeckInput, index?: number): boolean;
  /** Vista previa: dibuja los bordes de las celdas (se recuerda al volver a montar). */
  setCells(on: boolean): void;
  /** Vista previa: resalta un bloque de la slide actual (se recuerda al volver a montar). */
  highlight(blockIndex: number | null): void;
  /** Vista previa: cambios de variante sobre la slide actual (galería). Se pierden al volver a montar. */
  setPreview(change: PreviewChange): void;
  /** Vuelve a leer las slides del DOM. */
  refresh(): void;
}

export interface DeckProps extends DeckInput {
  /** Vista previa del editor: celdas con «+», bloques con «eliminar», sin clic para pasar de slide. */
  preview?: boolean;
  /** Slide de arranque (desde 0). Solo se lee al montar. */
  initialIndex?: number;
  /** Da el foco a la raíz al montar, para que el teclado (flechas, espacio…) funcione desde el principio. El editor no: tiene campos. */
  autofocus?: boolean;
  /** Clave donde el motor guarda el modo claro/oscuro elegido. */
  themeKey?: string;
  onSlide?: (index: number) => void;
  onBlock?: (blockIndex: number) => void;
  onAdd?: (cell: { col: number; row: number }) => void;
  onDelete?: (blockIndex: number) => void;
  onHover?: (blockIndex: number | null) => void;
  /** No se pudo dibujar el deck (mensaje) o ya se pudo (`undefined`). */
  onError?: (message: string | undefined) => void;
  /** Recibe el manejador al montarse (y `undefined` al desmontarse). */
  ref?: (handle: DeckHandle | undefined) => void;
}

/**
 * El deck pintado inline: un `<style>` y la raíz `.deck-root` con su carril, que llenan a su padre (el
 * padre pone el alto). Las props `deck`, `theme` y `files` son las de arranque; para cambiarlas se usa el
 * manejador (`rebuild` o `replaceSlides`). El motor se crea al montar y se destruye al desmontar.
 */
export default function Deck(props: DeckProps) {
  let host: HTMLDivElement | undefined;
  let engine: DeckEngine | undefined;
  let cells = false;
  let highlighted: number | null = null;
  // Con lo que se dibuja ahora: el HTML de `deck-render` lo maneja el motor, no Solid.
  let files = untrack(() => props.files);

  const fail = (e: unknown) => {
    props.onError?.(e instanceof Error ? e.message : String(e));
    return false;
  };

  function mount(input: DeckInput, index: number): boolean {
    if (!host) return false;
    try {
      const { html, config } = buildDeckMarkup(
        input.deck,
        input.theme,
        input.files,
        { preview: props.preview },
      );
      engine?.destroy();
      engine = undefined;
      host.innerHTML = html;
      const root = host.querySelector<HTMLElement>('.deck-root');
      if (!root) throw new Error('El deck no tiene raíz.');
      engine = createDeckEngine(root, {
        ...config,
        initialIndex: index,
        ...(props.themeKey && { themeKey: props.themeKey }),
        onSlide: (i) => props.onSlide?.(i),
        onBlock: (i) => props.onBlock?.(i),
        onAdd: (cell) => props.onAdd?.(cell),
        onDelete: (i) => props.onDelete?.(i),
        onHover: (i) => props.onHover?.(i),
      });
      if (props.autofocus) root.focus({ preventScroll: true });
      if (cells) engine.setCells(true);
      if (highlighted !== null) engine.highlight(highlighted);
      files = input.files;
      props.onError?.(undefined);
      return true;
    } catch (e) {
      return fail(e);
    }
  }

  const handle: DeckHandle = {
    go: (index, opts) => engine?.go(index, opts),
    index: () => engine?.index() ?? -1,
    replaceSlides(deck, indexes) {
      if (!engine) return false;
      try {
        for (const index of indexes)
          engine.replaceSlide(
            index,
            buildSlideHtml(deck, index, files, { preview: props.preview }),
          );
        props.onError?.(undefined);
        return true;
      } catch (e) {
        return fail(e);
      }
    },
    rebuild: (input, index) =>
      mount(input, index ?? Math.max(engine?.index() ?? 0, 0)),
    setCells(on) {
      cells = on;
      engine?.setCells(on);
    },
    highlight(blockIndex) {
      highlighted = blockIndex;
      engine?.highlight(blockIndex);
    },
    setPreview: (change) => engine?.setPreview(change),
    refresh: () => engine?.refresh(),
  };

  onMount(() => {
    mount(
      { deck: props.deck, theme: props.theme, files: props.files },
      props.initialIndex ?? 0,
    );
    props.ref?.(handle);
  });
  onCleanup(() => {
    engine?.destroy();
    engine = undefined;
    props.ref?.(undefined);
  });

  return <div ref={host} class={styles.host} />;
}
