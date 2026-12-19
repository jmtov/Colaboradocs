import type { DocumentAccess } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createResource } from 'solid-js';
import DocumentEditorsSheet from '@/document/components/DocumentEditorsSheet/DocumentEditorsSheet';

/**
 * Quién edita el documento y qué puede hacer quien mira (editar, cambiar la lista). `access()` es `undefined`
 * mientras carga y `null` si el documento todavía no está publicado (o no se pudo leer): ahí nadie más que su autor puede tocarlo.
 */
export function useDocumentAccess(id: () => string) {
  const review = useReview();
  const overlay = useOverlay();
  const [access, { refetch }] = createResource(id, async (documentId) => {
    const result = await review.documentAccess(documentId);
    return result.ok ? result.value : null;
  });
  const current = (): DocumentAccess | null | undefined =>
    access.loading ? undefined : access();

  /** Abre la hoja de quién puede editar y, si se guardó, vuelve a pedir la lista. */
  async function chooseEditors() {
    const now = current();
    if (!now?.canManage) return;
    if (review.tasks.people().length === 0) await review.tasks.loadPeople();
    if (review.labels.labels().length === 0) await review.labels.load();
    if (
      await overlay.sheet(DocumentEditorsSheet, {
        documentId: id(),
        access: now,
      })
    ) {
      await refetch();
    }
  }

  return { access: current, refetch, chooseEditors };
}
