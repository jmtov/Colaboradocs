import { createSignal } from 'solid-js';
import { useSnackbar } from '../../../snackbar/useSnackbar';

/** Estado y acciones de la hoja que muestra el PIN recién entregado. */
export function usePinResultSheet() {
  const snackbar = useSnackbar();
  const [copied, setCopied] = createSignal(false);

  async function copy(pin: string) {
    try {
      await navigator.clipboard.writeText(pin);
      setCopied(true);
    } catch {
      snackbar.error('No se pudo copiar. Selecciónalo y cópialo a mano.');
    }
  }

  return {
    copied,
    copy,
  };
}
