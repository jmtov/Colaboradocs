// Qué avisos hay a la vista y cuánto les queda. Sin JSX: quien los dibuja es SnackbarProvider.
import { createSignal } from 'solid-js';
import { MAX_SNACKBARS, SNACKBAR_MS } from './snackbar.constants';
import type { SnackbarItem, SnackbarStore } from './snackbar.types';

export function createSnackbarStore(): SnackbarStore {
  const [items, setItems] = createSignal<SnackbarItem[]>([]);
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  let nextId = 0;

  function dismiss(id: number) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    setItems((current) => current.filter((item) => item.id !== id));
  }

  const show: SnackbarStore['show'] = (message, options = {}) => {
    const tone = options.tone ?? 'info';
    const duration = options.durationMs ?? SNACKBAR_MS[tone];
    // El mismo aviso otra vez (p. ej. un error que se repite): se renueva su tiempo en vez de apilarlo.
    const repeated = items().find(
      (item) => item.message === message && item.tone === tone,
    );
    const id = repeated?.id ?? nextId++;
    clearTimeout(timers.get(id));
    timers.set(
      id,
      setTimeout(() => dismiss(id), duration),
    );
    if (repeated) return;
    setItems((current) => {
      const next = [...current, { id, message, tone }];
      for (const old of next.slice(
        0,
        Math.max(0, next.length - MAX_SNACKBARS),
      )) {
        clearTimeout(timers.get(old.id));
        timers.delete(old.id);
      }
      return next.slice(-MAX_SNACKBARS);
    });
  };

  return {
    items,
    dismiss,
    show,
    success: (message) => show(message, { tone: 'success' }),
    error: (message) => show(message, { tone: 'error' }),
  };
}
