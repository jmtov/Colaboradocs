import type { Label } from '@colaboradocs/review-core';
import {
  openAfterMenuCloses,
  toggleMenuBelow,
  useOverlay,
  useReview,
  useSnackbar,
} from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import UploadSheet from '@/document/components/UploadSheet/UploadSheet';
import { editPath, navigate } from '@/shared/router/router';
import LabelsSheet from '@/shared/ui/LabelsSheet/LabelsSheet';

/**
 * Estado y acciones del menú de un documento. `id` llega como accessor porque
 * se lee al pulsar, no al crear. Las refs las asigna el .tsx.
 */
export function useDocumentMenu(
  id: () => string,
  title: () => string,
  labels: () => Label[],
) {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  function toggle() {
    toggleMenuBelow(refs.trigger, refs.menu);
  }

  function onToggle(event: ToggleEvent) {
    setOpen(event.newState === 'open');
    if (event.newState === 'closed') setConfirming(false);
  }

  function edit() {
    openAfterMenuCloses(refs.menu, () => navigate(editPath(id())));
  }

  function replace() {
    openAfterMenuCloses(
      refs.menu,
      () => void overlay.sheet(UploadSheet, { target: { replaceId: id() } }),
    );
  }

  async function chooseLabels() {
    if (review.labels.labels().length === 0) await review.labels.load();
    const ids = await overlay.sheet(LabelsSheet, {
      kicker: 'Documentos',
      subject: title(),
      labels: review.labels.labels(),
      groups: review.labels.groups(),
      current: labels().map((label) => label.id),
    });
    if (!ids) return;
    try {
      await review.putDocumentLabels(id(), ids);
    } catch {
      snackbar.error('No se pudieron guardar las etiquetas.');
    }
  }

  function editLabels() {
    openAfterMenuCloses(refs.menu, () => void chooseLabels());
  }

  function askArchive() {
    setConfirming(true);
  }

  function cancelArchive() {
    setConfirming(false);
  }

  async function archive() {
    setBusy(true);
    const result = await review.archiveDocument(id());
    setBusy(false);
    refs.menu.hidePopover();
    if (result.ok) snackbar.success('Documento archivado.');
    else snackbar.error(result.message);
  }

  return {
    refs,
    open,
    confirming,
    busy,
    toggle,
    onToggle,
    edit,
    replace,
    editLabels,
    askArchive,
    cancelArchive,
    archive,
  };
}
