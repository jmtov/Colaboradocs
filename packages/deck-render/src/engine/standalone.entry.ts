/**
 * ADAPTADOR TEMPORAL del documento autónomo (`renderDeck`). Se retira cuando la web deje el iframe
 * (paso 3 del plan: `<Deck>` monta el motor inline y no hay mensajes).
 *
 * Es el punto de entrada del script que va dentro del HTML: junta el motor (`createDeckEngine`) con
 * lo que el documento suelto necesita y que el motor, a propósito, no tiene:
 *  - la URL: la slide va en el hash (`#3`) y el hash lleva a la slide;
 *  - el protocolo de mensajes con la página que lo contiene en un iframe (`deckSlide`, `deckGo`,
 *    `deckBlock`, `deckAdd`, `deckDelete`, `deckHover`, `deckHighlight`, `deckCells`, `deckPreview`,
 *    `deckReplace`, `deckInset`). Fuera de un iframe no registra nada de eso.
 *
 * `scripts/build-engine.mjs` lo empaqueta (con el motor) en `standalone.generated.ts`.
 */
import type { ColorMode } from '@colaboradocs/deck-core';
import { createDeckEngine } from './engine';

interface StandaloneConfig {
  baseMode?: ColorMode;
  themeToggle?: boolean;
  preview?: boolean;
  topZone?: number;
  countdownMaxHours?: number;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;

function start() {
  const root = document.querySelector<HTMLElement>('.deck-root');
  if (!root) return;
  const config =
    (window as unknown as { DECK_CONFIG?: StandaloneConfig }).DECK_CONFIG ?? {};
  const framed = window.parent !== window;
  const post = (message: unknown) => window.parent.postMessage(message, '*');
  const fromHash = () => (Number.parseInt(location.hash.slice(1), 10) || 1) - 1;

  const engine = createDeckEngine(root, {
    ...config,
    initialIndex: fromHash(),
    onSlide: (index) => {
      try {
        history.replaceState(null, '', `#${index + 1}`);
      } catch {
        // un documento sin origen (srcdoc en un iframe aislado) no puede escribir la URL; el aviso a la página sigue
      }
      if (framed) post({ deckSlide: index + 1 });
    },
    ...(framed && {
      onBlock: (index: number) => post({ deckBlock: index }),
      onAdd: (cell: { col: number; row: number }) => post({ deckAdd: cell }),
      onDelete: (index: number) => post({ deckDelete: index }),
      onHover: (index: number | null) => post({ deckHover: index }),
    }),
  });
  window.addEventListener('hashchange', () => engine.go(fromHash()));
  // Suelto, el teclado funciona desde el primer momento. En un iframe no se roba el foco a la página.
  if (!framed) root.focus({ preventScroll: true });
  if (!framed) return;

  window.addEventListener('message', (e: MessageEvent) => {
    if (e.source !== window.parent) return;
    const data = asRecord(e.data);
    if (!data) return;
    if (typeof data.deckGo === 'number') engine.go(data.deckGo - 1);
    // Dentro de un iframe env(safe-area-inset-*) vale 0: la página que lo contiene manda las medidas.
    const inset = asRecord(data.deckInset);
    if (inset) {
      for (const side of SIDES)
        root.style.setProperty(
          `--safe-${side}`,
          `${Number(inset[side]) || 0}px`,
        );
    }
    if (!config.preview) return;
    const replace = asRecord(data.deckReplace);
    if (
      replace &&
      typeof replace.index === 'number' &&
      typeof replace.html === 'string'
    )
      engine.replaceSlide(replace.index, replace.html);
    if ('deckHighlight' in data)
      engine.highlight(
        typeof data.deckHighlight === 'number' ? data.deckHighlight : null,
      );
    if ('deckCells' in data) engine.setCells(!!data.deckCells);
    const preview = asRecord(data.deckPreview);
    if (preview) engine.setPreview(preview);
  });
}

start();
