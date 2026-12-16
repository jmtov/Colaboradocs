import type { LabelRole } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { onMount } from 'solid-js';
import { useLabelActions } from '@/label/hooks/useLabelActions.hooks';

/** Los roles de etiqueta y lo que un admin hace con ellos: crear, editar y borrar. Las etiquetas y sus grupos se gestionan en la home. */
export function useLabelRolesPanel() {
  const review = useReview();
  const actions = useLabelActions();

  onMount(() => void review.labels.load());

  return {
    roles: () => review.labels.roles(),
    createRole: () => void actions.createRole(),
    editRole: (role: LabelRole) => void actions.editRole(role.id),
    removeRole: (role: LabelRole) => void actions.removeRole(role.id),
  };
}
