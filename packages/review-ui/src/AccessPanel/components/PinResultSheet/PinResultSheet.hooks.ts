import { createSignal } from 'solid-js';
import { useNotify } from '../../../notify/useNotify';

/** Estado y acciones de la hoja que muestra el PIN recién entregado. */
export function usePinResultSheet() {
  const notify = useNotify();
  const [copied, setCopied] = createSignal(false);

  async function copy(pin: string) {
    try {
      await navigator.clipboard.writeText(pin);
      setCopied(true);
    } catch {
      notify.error('No se pudo copiar. Selecciónalo y cópialo a mano.');
    }
  }

  return {
    copied,
    copy,
  };
}
