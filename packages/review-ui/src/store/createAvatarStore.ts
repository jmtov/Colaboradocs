import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';

export type AvatarOutcome = { ok: true } | { ok: false; message: string };

/**
 * Mi imagen de perfil como una dirección `blob:` (la imagen pide sesión, así que no se puede poner
 * directo en un `<img src>`). Se pide una vez y se guarda; `clear` la suelta al salir.
 */
export function createAvatarStore(api: ReviewApi) {
  const [url, setUrl] = createSignal<string | null>(null);
  let loaded = false;

  function show(blob: Blob | null) {
    const previous = url();
    if (previous) URL.revokeObjectURL(previous);
    setUrl(blob ? URL.createObjectURL(blob) : null);
  }

  /** Pide la imagen la primera vez; después ya la tiene. */
  async function load() {
    if (loaded) return;
    loaded = true;
    try {
      show(await api.fetchMyAvatar());
    } catch {
      // Sin la imagen se muestran las iniciales; no es crítico. La próxima vez se vuelve a intentar.
      loaded = false;
    }
  }

  async function save(image: Blob): Promise<AvatarOutcome> {
    try {
      await api.putMyAvatar(image);
    } catch {
      return {
        ok: false,
        message: 'No se pudo subir la imagen. Intenta de nuevo.',
      };
    }
    loaded = true;
    show(image);
    return { ok: true };
  }

  async function remove(): Promise<AvatarOutcome> {
    try {
      await api.deleteMyAvatar();
    } catch {
      return {
        ok: false,
        message: 'No se pudo quitar la imagen. Intenta de nuevo.',
      };
    }
    show(null);
    return { ok: true };
  }

  function clear() {
    loaded = false;
    show(null);
  }

  return { url, load, save, remove, clear };
}
