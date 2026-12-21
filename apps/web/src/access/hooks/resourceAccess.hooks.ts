import type { ResourceAccess, ResourceType } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createResource } from 'solid-js';
import EditorsSheet from '@/access/components/EditorsSheet/EditorsSheet';

/**
 * Quién edita un documento o una presentación y qué puede hacer quien mira (editar, cambiar la lista).
 * `access()` es `undefined` mientras carga y `null` si todavía no está publicado (o no se pudo leer):
 * ahí nadie más que su autor puede tocarlo.
 */
export function useResourceAccess(type: ResourceType, id: () => string) {
  const review = useReview();
  const overlay = useOverlay();
  const [access, { refetch }] = createResource(id, async (resourceId) => {
    const result = await review.resourceAccess(type, resourceId);
    return result.ok ? result.value : null;
  });
  const current = (): ResourceAccess | null | undefined =>
    access.loading ? undefined : access();

  /** Abre la hoja de quién puede editar y, si se guardó, vuelve a pedir la lista. */
  async function chooseEditors() {
    const now = current();
    if (!now?.canManage) return;
    if (review.tasks.people().length === 0) await review.tasks.loadPeople();
    if (review.labels.labels().length === 0) await review.labels.load();
    if (
      await overlay.sheet(EditorsSheet, {
        type,
        id: id(),
        access: now,
      })
    ) {
      await refetch();
    }
  }

  return { access: current, refetch, chooseEditors };
}
