import type { Label } from '@colaboradocs/review-core';
import { useReview, useSnackbar } from '@colaboradocs/review-ui';
import { useOverlay as useLayers } from '@enrique/ui';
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
  const layers = useLayers();
  const labelPicker = useLabelPicker();
  const pin = usePin('deck', id);
  const online = useOnline();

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

  function askArchive() {
    void layers.confirm({
      title: `¿Archivar «${title()}»?`,
      message: 'Se oculta de la home. Sus comentarios se conservan.',
      confirmLabel: 'Archivar',
      pendingLabel: 'Archivando…',
      action: async () => {
        try {
          await review.archiveDeck(id());
        } catch {
          snackbar.error('No se pudo archivar.');
          return false;
        }
        snackbar.success('Presentación archivada.');
        onChange();
        return true;
      },
    });
  }

  return {
    /** Editar, etiquetar y archivar necesitan al servidor: sin red se deshabilitan. */
    online,
    pin,
    edit: () => navigate(deckEditPath(id())),
    editLabels: () => void chooseLabels(),
    askArchive,
  };
}
