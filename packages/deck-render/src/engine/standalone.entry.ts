/**
 * Punto de entrada del script del documento autónomo (`renderDeck`): junta el motor (`createDeckEngine`)
 * con lo que un documento suelto necesita y que el motor, a propósito, no tiene: la URL (la slide va en
 * el hash, `#3`, y el hash lleva a la slide) y el foco del teclado al abrir. La web no usa este script:
 * monta el motor inline (`<Deck>`).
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
  virtualize?: boolean;
}

function start() {
  const root = document.querySelector<HTMLElement>('.deck-root');
  if (!root) return;
  const config =
    (window as unknown as { DECK_CONFIG?: StandaloneConfig }).DECK_CONFIG ?? {};
  const fromHash = () => (Number.parseInt(location.hash.slice(1), 10) || 1) - 1;

  const engine = createDeckEngine(root, {
    ...config,
    initialIndex: fromHash(),
    onSlide: (index) => {
      try {
        history.replaceState(null, '', `#${index + 1}`);
      } catch {
        // un documento sin origen no puede escribir la URL; la navegación sigue
      }
    },
  });
  window.addEventListener('hashchange', () => engine.go(fromHash()));
  // Suelto, el teclado funciona desde el primer momento.
  root.focus({ preventScroll: true });
}

start();
