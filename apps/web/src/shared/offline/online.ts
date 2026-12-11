import { createSignal, onCleanup } from 'solid-js';

/** Si el navegador cree tener red. Solo es una pista: `true` no asegura que el servidor responda. */
export function useOnline(): () => boolean {
  const [online, setOnline] = createSignal(navigator.onLine);
  const on = () => setOnline(true);
  const off = () => setOnline(false);
  window.addEventListener('online', on);
  window.addEventListener('offline', off);
  onCleanup(() => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  });
  return online;
}
