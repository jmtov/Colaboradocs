import type { Label } from '@colaboradocs/review-core';
import {
  openAfterMenuCloses,
  toggleMenuBelow,
  useOverlay,
  useReview,
  useSnackbar,
} from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { deckEditPath, navigate } from '@/shared/router/router';
import LabelsSheet from '@/shared/ui/LabelsSheet/LabelsSheet';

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
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  function onToggle(event: ToggleEvent) {
    setOpen(event.newState === 'open');
    if (event.newState === 'closed') setConfirming(false);
  }

  async function chooseLabels() {
    if (review.labels.labels().length === 0) await review.labels.load();
    const ids = await overlay.sheet(LabelsSheet, {
      kicker: 'Presentaciones',
      subject: title(),
      labels: review.labels.labels(),
      groups: review.labels.groups(),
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
    refs,
    open,
    confirming,
    busy,
    toggle: () => toggleMenuBelow(refs.trigger, refs.menu),
    onToggle,
    edit: () =>
      openAfterMenuCloses(refs.menu, () => navigate(deckEditPath(id()))),
    editLabels: () => openAfterMenuCloses(refs.menu, () => void chooseLabels()),
    askArchive: () => setConfirming(true),
    cancelArchive: () => setConfirming(false),
    archive,
  };
}
