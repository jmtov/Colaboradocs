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
import { useLabelPicker } from '@/label/hooks/useLabelPicker.hooks';
import { useOfflineCopy } from '@/shared/offline/offlineCopy.hooks';
import { useOnline } from '@/shared/offline/online';
import { editPath, navigate } from '@/shared/router/router';
import { usePin } from '../../pin.hooks';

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
  const labelPicker = useLabelPicker();
  const pin = usePin('document', id);
  const offlineCopy = useOfflineCopy('document', id, () => ({
    title: title(),
  }));
  const online = useOnline();
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  function toggle() {
    toggleMenuBelow(refs.trigger, refs.menu);
  }

  function togglePin() {
    refs.menu.hidePopover();
    pin.toggle();
  }

  function toggleOfflineCopy() {
    refs.menu.hidePopover();
    void offlineCopy.toggle();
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
    const ids = await labelPicker.pick({
      kicker: 'Documentos',
      subject: title(),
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
    /** Editar, etiquetar, reemplazar y archivar necesitan al servidor: sin red se deshabilitan. */
    online,
    refs,
    open,
    confirming,
    busy,
    toggle,
    pin,
    togglePin,
    offlineCopy,
    toggleOfflineCopy,
    onToggle,
    edit,
    replace,
    editLabels,
    askArchive,
    cancelArchive,
    archive,
  };
}
