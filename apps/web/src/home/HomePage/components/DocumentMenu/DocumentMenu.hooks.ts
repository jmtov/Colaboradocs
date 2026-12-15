import type { Label } from '@colaboradocs/review-core';
import { useOverlay, useReview, useSnackbar } from '@colaboradocs/review-ui';
import { useOverlay as useLayers } from '@enrique/ui';
import UploadSheet from '@/document/components/UploadSheet/UploadSheet';
import { useLabelPicker } from '@/label/hooks/useLabelPicker.hooks';
import { useOfflineCopy } from '@/shared/offline/offlineCopy.hooks';
import { useOnline } from '@/shared/offline/online';
import { editPath, navigate } from '@/shared/router/router';
import { usePin } from '../../pin.hooks';

/**
 * Estado y acciones del menú de un documento. `id` llega como accessor porque
 * se lee al pulsar, no al crear.
 */
export function useDocumentMenu(
  id: () => string,
  title: () => string,
  labels: () => Label[],
) {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();
  const layers = useLayers();
  const labelPicker = useLabelPicker();
  const pin = usePin('document', id);
  const offlineCopy = useOfflineCopy('document', id, () => ({
    title: title(),
  }));
  const online = useOnline();

  function toggleOfflineCopy() {
    void offlineCopy.toggle();
  }

  function edit() {
    navigate(editPath(id()));
  }

  function replace() {
    void overlay.sheet(UploadSheet, { target: { replaceId: id() } });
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
    void chooseLabels();
  }

  function askArchive() {
    void layers.confirm({
      title: `¿Archivar «${title()}»?`,
      message:
        'Se oculta de la home. Sus comentarios se conservan y reaparecen si lo vuelves a subir.',
      confirmLabel: 'Archivar',
      pendingLabel: 'Archivando…',
      action: async () => {
        const result = await review.archiveDocument(id());
        if (result.ok) snackbar.success('Documento archivado.');
        else snackbar.error(result.message);
        return result.ok;
      },
    });
  }

  return {
    /** Editar, etiquetar, reemplazar y archivar necesitan al servidor: sin red se deshabilitan. */
    online,
    pin,
    offlineCopy,
    toggleOfflineCopy,
    edit,
    replace,
    editLabels,
    askArchive,
  };
}
