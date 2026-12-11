import {
  type CatalogLabel,
  type LabelGroup,
  type LabelRole,
  matchesSearch,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createMemo, createSignal, onMount } from 'solid-js';
import { useLabelActions } from '@/label/hooks/useLabelActions.hooks';

/** Una sección de la lista: un grupo (o `null`, las que no tienen) con sus etiquetas. A diferencia del selector, un grupo vacío también se ve: hay que poder renombrarlo o borrarlo. */
export type PanelSection = {
  group: LabelGroup | null;
  labels: CatalogLabel[];
};

/** Con más etiquetas que estas, la lista lleva buscador (ver DESIGN.md). */
export const LABELS_SEARCH_THRESHOLD = 5;

/** Las etiquetas y sus grupos (los mismos para tareas, documentos y presentaciones) y lo que un admin hace con ellos: crear, editar, mover de grupo y borrar. */
export function useLabelsPanel() {
  const review = useReview();
  const actions = useLabelActions();

  onMount(() => void review.labels.load());

  const [query, setQuery] = createSignal('');
  const total = () => review.labels.labels().length;
  const searchable = () => total() > LABELS_SEARCH_THRESHOLD;
  const searching = () => searchable() && query().trim() !== '';

  const sections = createMemo<PanelSection[]>(() => {
    const labels = review.labels
      .labels()
      .filter((label) => !searching() || matchesSearch(label.name, query()));
    const groups = review.labels.groups();
    const known = new Set(groups.map((group) => group.id));
    // Buscando, un grupo sin coincidencias no se muestra; sin buscar, también los vacíos (hay que poder borrarlos).
    const result: PanelSection[] = groups
      .map((group) => ({
        group,
        labels: labels.filter((label) => label.groupId === group.id),
      }))
      .filter((section) => !searching() || section.labels.length > 0);
    const loose = labels.filter(
      (label) => label.groupId === null || !known.has(label.groupId),
    );
    if (loose.length > 0) result.push({ group: null, labels: loose });
    return result;
  });

  const visibleCount = () =>
    sections().reduce((sum, section) => sum + section.labels.length, 0);

  return {
    sections,
    query,
    setQuery,
    searchable,
    noMatch: () => searching() && sections().length === 0,
    summary: () => (searching() ? `${visibleCount()} de ${total()}` : null),
    hasGroups: () => review.labels.groups().length > 0,
    isEmpty: () =>
      review.labels.labels().length === 0 &&
      review.labels.groups().length === 0,
    create: (groupId: string | null) => void actions.createLabel(groupId),
    edit: (label: CatalogLabel) => void actions.editLabel(label.id),
    remove: (label: CatalogLabel) => void actions.removeLabel(label.id),
    createGroup: () => void actions.createGroup(),
    renameGroup: (group: LabelGroup) => void actions.renameGroup(group.id),
    removeGroup: (group: LabelGroup) => void actions.removeGroup(group.id),
    roles: () => review.labels.roles(),
    createRole: () => void actions.createRole(),
    editRole: (role: LabelRole) => void actions.editRole(role.id),
    removeRole: (role: LabelRole) => void actions.removeRole(role.id),
  };
}
