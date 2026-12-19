import type { JSX } from 'solid-js';
import { useElementSize } from '@/shared/hooks/useElementSize/useElementSize';
import styles from './DeckStage.module.css';

/** Cuánto tapan las barras flotantes: se pasan como `ref` a la barra de arriba y a la de abajo. */
export function useBarSizes() {
  return { top: useElementSize(), bottom: useElementSize() };
}

type Props = {
  /** Las medidas de las barras (`useBarSizes`). */
  sizes: ReturnType<typeof useBarSizes>;
  /** El deck, a pantalla completa. */
  deck: JSX.Element;
  /** Las barras flotantes (la de arriba y la de abajo); cada una recibe su `ref` de `sizes`. */
  bars: JSX.Element;
  /** Hay barra arriba (por omisión sí): si no, el deck solo respeta el área segura. */
  barTop?: boolean;
  /** Hay barra abajo (por omisión sí). */
  barBottom?: boolean;
  /** Es el editor (marca el nodo, para quien inspecciona la página). */
  editor?: boolean;
};

/**
 * El lienzo de un deck con barras encima: el deck llena la pantalla y las barras flotan, en un contenedor
 * fijo que deja pasar el puntero (cada barra lo recupera). Publica lo que tapan cada una para el deck.
 * Lo usan el editor y el visor.
 */
export default function DeckStage(props: Props) {
  const barTop = () => props.barTop !== false;
  const barBottom = () => props.barBottom !== false;
  return (
    <div
      class={styles.stage}
      classList={{
        [styles.barTop ?? '']: barTop(),
        [styles.barBottom ?? '']: barBottom(),
      }}
      data-deck-editor={props.editor ? '' : undefined}
      // biome-ignore lint/plugin: lo que tapan las barras es un dato de runtime (lo mide `useElementSize`)
      style={{
        '--bar-top-h': barTop()
          ? `${props.sizes.top.size().height}px`
          : undefined,
        '--bar-bottom-h': barBottom()
          ? `${props.sizes.bottom.size().height}px`
          : undefined,
      }}
    >
      <main class={styles.deck}>{props.deck}</main>
      <div class={styles.bars}>{props.bars}</div>
    </div>
  );
}
