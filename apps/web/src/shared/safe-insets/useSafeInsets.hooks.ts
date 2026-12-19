import { createSignal, onCleanup, onMount } from 'solid-js';
import {
  measureSafeInsets,
  type SafeInsets,
  sameInsets,
} from './safeInsets.utils';

/**
 * Las áreas seguras del teléfono en px, medidas con los tokens `--safe-*`. Se vuelven a medir al
 * cambiar el tamaño o girar la pantalla; el accessor solo notifica si algún lado cambió. Se llama
 * dentro de un componente (limpia sus listeners al desmontar).
 */
export function useSafeInsets(): () => SafeInsets {
  const [insets, setInsets] = createSignal<SafeInsets>(
    { top: 0, right: 0, bottom: 0, left: 0 },
    { equals: sameInsets },
  );
  const update = () => setInsets(measureSafeInsets());
  onMount(() => {
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
  });
  onCleanup(() => {
    window.removeEventListener('resize', update);
    window.removeEventListener('orientationchange', update);
  });
  return insets;
}
