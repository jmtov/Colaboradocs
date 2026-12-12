import { createSignal, onCleanup } from 'solid-js';

const [hiders, setHiders] = createSignal(0);

/** Hay una pantalla que dice por sí misma que no pudo cargar: la franja de «mostrando la copia» se calla. */
export const noticeHidden = () => hiders() > 0;

/** La pantalla que lo llama oculta la franja mientras esté montada. */
export function useHideOfflineNotice() {
  setHiders((count) => count + 1);
  onCleanup(() => setHiders((count) => count - 1));
}
