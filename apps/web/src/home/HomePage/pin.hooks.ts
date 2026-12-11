import type { PinKind } from '@colaboradocs/review-core';
import { useReview, useSnackbar } from '@colaboradocs/review-ui';
import { onMount } from 'solid-js';

/** Fijar y quitar de «Fijados» un documento, una presentación o una etiqueta (`id` llega como accessor: se lee al pulsar). */
export function usePin(kind: PinKind, id: () => string) {
  const review = useReview();
  const snackbar = useSnackbar();
  // La lista se pide una sola vez, aunque la pidan muchas tarjetas a la vez.
  onMount(() => void review.pins.load());

  const pinned = () => review.pins.isPinned(kind, id());

  async function toggle() {
    const result = pinned()
      ? await review.pins.unpin(kind, id())
      : await review.pins.pin(kind, id());
    if (!result.ok) snackbar.error(result.message);
  }

  return {
    pinned,
    label: () => (pinned() ? 'Quitar de fijados' : 'Fijar'),
    toggle: () => void toggle(),
  };
}
