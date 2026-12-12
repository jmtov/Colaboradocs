import type { Label } from '@colaboradocs/review-core';
import {
  openAfterMenuCloses,
  toggleMenuBelow,
  useOverlay,
  useReview,
  useSnackbar,
} from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { useLabelPicker } from '@/label/hooks/useLabelPicker.hooks';
import { useOnline } from '@/shared/offline/online';
import { deckEditPath, navigate } from '@/shared/router/router';
import { usePin } from '../../pin.hooks';

/** Estado y acciones del menú de una presentación (`id` llega como accessor: se lee al pulsar). */
export function useDeckMenu(
  id: () => string,
  title: () => string,
  labels: () => Label[],
  onChange: () => void,
) {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();
  const labelPicker = useLabelPicker();
  const pin = usePin('deck', id);
  const online = useOnline();
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  function onToggle(event: ToggleEvent) {
    setOpen(event.newState === 'open');
    if (event.newState === 'closed') setConfirming(false);
  }

  async function chooseLabels() {
    const ids = await labelPicker.pick({
      kicker: 'Presentaciones',
      subject: title(),
      current: labels().map((label) => label.id),
    });
    if (!ids) return;
    try {
      await review.putDeckLabels(id(), ids);
      onChange();
    } catch {
      snackbar.error('No se pudieron guardar las etiquetas.');
    }
  }

  async function archive() {
    setBusy(true);
    try {
      await review.archiveDeck(id());
      snackbar.success('Presentación archivada.');
      onChange();
    } catch {
      snackbar.error('No se pudo archivar.');
    } finally {
      setBusy(false);
      refs.menu.hidePopover();
    }
  }

  return {
    /** Editar, etiquetar y archivar necesitan al servidor: sin red se deshabilitan. */
    online,
    refs,
    open,
    confirming,
    busy,
    toggle: () => toggleMenuBelow(refs.trigger, refs.menu),
    pin,
    togglePin: () => {
      refs.menu.hidePopover();
      pin.toggle();
    },
    onToggle,
    edit: () =>
      openAfterMenuCloses(refs.menu, () => navigate(deckEditPath(id()))),
    editLabels: () => openAfterMenuCloses(refs.menu, () => void chooseLabels()),
    askArchive: () => setConfirming(true),
    cancelArchive: () => setConfirming(false),
    archive,
  };
}
