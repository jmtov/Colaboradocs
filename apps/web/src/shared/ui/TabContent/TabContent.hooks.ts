import { createEffect, createSignal, on } from 'solid-js';
import { createPageTransition } from '@/shared/router/pageTransition';
import { transitionMs } from '@/shared/router/transition.utils';

/**
 * La transición del contenido de unos tabs. Reutiliza la de páginas de la app; la duración sale del CSS
 * (0 con «reducir movimiento»).
 */
export function useTabContent<K extends string>(
  current: () => K,
  order: () => Record<K, number>,
) {
  const refs = {} as { content: HTMLDivElement };
  // +1 si el tab nuevo está a la derecha del anterior, -1 si a la izquierda. Se fija antes de que arranque la salida.
  const [direction, setDirection] = createSignal<1 | -1>(1);
  createEffect(
    on(
      current,
      (next, previous) => {
        if (previous) {
          setDirection(order()[next] > order()[previous] ? 1 : -1);
        }
      },
      { defer: true },
    ),
  );
  const { displayed, phase } = createPageTransition({
    path: current,
    duration: () => transitionMs(refs.content),
    instant: () => false,
  });
  return {
    refs,
    /** El tab cuyo contenido se muestra ahora. */
    shown: displayed as () => K,
    phase,
    direction,
  };
}
