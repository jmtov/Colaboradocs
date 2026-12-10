import { useOverlay, useReview } from '@colaboradocs/review-ui';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import type {
  ManageItems,
  SelectItem,
} from '@/shared/ui/SelectSheet/SelectSheet.types';
import { labelGroups, labelItems } from '../label.utils';
import { useLabelActions } from './useLabelActions.hooks';

type CatalogLabel = { id: string; name: string; groupId: string | null };

/** Lo que la hoja de selección ofrece a quien administra etiquetas. */
type SheetActions = {
  create?: { label: string; run: () => Promise<SelectItem | undefined> };
  manage?: ManageItems;
};

const asItem = (label: CatalogLabel) => labelItems([label])[0] as SelectItem;

/**
 * Las etiquetas como opciones de una hoja de selección, con lo que un admin puede hacer desde la lista (crear una
 * nueva, editar o borrar las que hay). Lo usan el campo «Etiquetas» de un formulario y el etiquetado de documentos y presentaciones.
 */
export function useLabelPicker() {
  const review = useReview();
  const overlay = useOverlay();
  const actions = useLabelActions();

  /** Las opciones de crear y de editar o borrar, o `undefined` si quien mira no administra etiquetas. */
  function sheetActions(onRemoved?: (id: string) => void): SheetActions {
    if (!actions.canManage()) return {};
    const create = {
      label: 'Nueva etiqueta',
      run: async () => {
        const label = await actions.createLabel();
        return label ? asItem(label) : undefined;
      },
    };
    const manage: ManageItems = {
      edit: async (id) => {
        const label = await actions.editLabel(id);
        return label ? asItem(label) : undefined;
      },
      remove: async (id) => {
        const removed = await actions.removeLabel(id);
        if (removed) onRemoved?.(id);
        return removed;
      },
    };
    return { create, manage };
  }

  return {
    canManage: actions.canManage,
    items: () => labelItems(review.labels.labels()),
    groups: () => labelGroups(review.labels.groups()),
    hasLabels: () => review.labels.labels().length > 0,
    sheetActions,

    /**
     * Elegir las etiquetas de algo (un documento, una presentación) en una hoja con confirmación. Resuelve con la
     * lista completa que queda, o sin resultado si se cierra sin guardar.
     */
    async pick(options: {
      kicker: string;
      /** El título de lo que se etiqueta; sin él, el título es solo «Etiquetas». */
      subject?: string;
      current: string[];
    }): Promise<string[] | undefined> {
      if (review.labels.labels().length === 0) await review.labels.load();
      const known = new Set(review.labels.labels().map((label) => label.id));
      return overlay.sheet(SelectSheet, {
        kicker: options.kicker,
        title: options.subject
          ? `Etiquetas de «${options.subject}»`
          : 'Etiquetas',
        items: labelItems(review.labels.labels()),
        groups: labelGroups(review.labels.groups()),
        selection: 'multiple' as const,
        mode: 'confirm' as const,
        // Solo cuentan las que siguen en el catálogo: una borrada no se vuelve a guardar.
        selected: options.current.filter((id) => known.has(id)),
        searchLabel: 'Buscar etiquetas',
        ungroupedTitle: 'Sin grupo',
        emptyLabel: actions.canManage()
          ? 'Todavía no hay etiquetas.'
          : 'Todavía no hay etiquetas. Un admin puede crearlas en Configuración.',
        confirmLabel: 'Guardar',
        ...sheetActions(),
      });
    },
  };
}
