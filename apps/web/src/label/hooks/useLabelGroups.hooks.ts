import { useReview } from '@colaboradocs/review-ui';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import { groupItems } from '../label.utils';
import { useLabelActions } from './useLabelActions.hooks';

/** Los grupos de etiquetas como elementos de una hoja de selección, con crear, renombrar y borrar desde la lista. */
export function useLabelGroups() {
  const review = useReview();
  const actions = useLabelActions();

  const asItem = (group: { id: string; name: string } | undefined) =>
    group ? { id: group.id, title: group.name } : undefined;

  return {
    /** Los grupos de ahora (reactivo con el catálogo). */
    items: (): SelectItem[] => groupItems(review.labels.groups()),
    create: async () => asItem(await actions.createGroup()),
    rename: async (id: string) => asItem(await actions.renameGroup(id)),
    remove: (id: string) => actions.removeGroup(id),
  };
}
