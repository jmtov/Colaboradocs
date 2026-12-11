import { MAX_PINS, type Pin, type PinKind } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';
import { ApiRequestError } from '../api/review.api';

export type PinOutcome = { ok: true } | { ok: false; message: string };

/** «Fijados»: lo que la persona dejó a mano. Se pide al usarlo; cada cambio trae la lista nueva. */
export function createPinsStore(api: ReviewApi) {
  const [pins, setPins] = createSignal<Pin[] | null>(null);

  let loading: Promise<void> | null = null;

  /** Pide la lista una sola vez aunque la pidan muchas tarjetas a la vez; con `force`, de nuevo. */
  function load(force = false): Promise<void> {
    if (!force && (pins() !== null || loading))
      return loading ?? Promise.resolve();
    loading = (async () => {
      try {
        setPins(await api.fetchPins());
      } catch {
        // Sin la lista, «Fijados» se ve vacío; no es crítico.
        if (pins() === null) setPins([]);
      }
      loading = null;
    })();
    return loading;
  }

  async function set(pin: Pin, pinned: boolean): Promise<PinOutcome> {
    try {
      setPins(await api.setPin(pin, pinned));
      return { ok: true };
    } catch (error) {
      if (
        error instanceof ApiRequestError &&
        error.code === 'invalid_request'
      ) {
        return {
          ok: false,
          message: error.details[0] ?? `Puedes fijar hasta ${MAX_PINS} cosas.`,
        };
      }
      return { ok: false, message: 'No se pudo cambiar lo fijado.' };
    }
  }

  return {
    pins,
    load,
    isPinned: (kind: PinKind, id: string) =>
      (pins() ?? []).some((pin) => pin.kind === kind && pin.id === id),
    pin: (kind: PinKind, id: string) => set({ kind, id }, true),
    unpin: (kind: PinKind, id: string) => set({ kind, id }, false),
  };
}
