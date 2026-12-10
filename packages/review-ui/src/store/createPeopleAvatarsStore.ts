import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';

/**
 * Las imágenes de perfil de las otras personas, como direcciones `blob:` (la imagen pide sesión).
 * Cada una se pide una sola vez por versión (`updated_at` de la imagen): si la persona la cambia, la
 * tarea trae otra versión y se vuelve a pedir. `clear` las suelta al salir.
 */
export function createPeopleAvatarsStore(api: ReviewApi) {
  const [urls, setUrls] = createSignal<ReadonlyMap<string, string>>(new Map());
  const requested = new Set<string>();

  async function load(id: string, version: string) {
    const key = `${id}:${version}`;
    try {
      const blob = await api.fetchPersonAvatar(id);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      setUrls((current) => {
        const next = new Map(current);
        // Las versiones viejas de la misma persona ya no sirven.
        for (const [other, old] of current) {
          if (other.startsWith(`${id}:`) && other !== key) {
            URL.revokeObjectURL(old);
            next.delete(other);
          }
        }
        next.set(key, url);
        return next;
      });
    } catch {
      // Sin la imagen se muestran las iniciales; la próxima lectura lo reintenta.
      requested.delete(key);
    }
  }

  /**
   * La imagen de esa persona en esa versión, o `null` mientras llega (o si no tiene). Leerla la pide la
   * primera vez; sin versión (no tiene imagen) no pide nada.
   */
  function urlFor(id: string | null, version: string | null): string | null {
    if (!id || !version) return null;
    const key = `${id}:${version}`;
    if (!requested.has(key)) {
      requested.add(key);
      void load(id, version);
    }
    return urls().get(key) ?? null;
  }

  function clear() {
    for (const url of urls().values()) URL.revokeObjectURL(url);
    requested.clear();
    setUrls(new Map());
  }

  return { urlFor, clear };
}
