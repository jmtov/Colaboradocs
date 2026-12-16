import {
  type CatalogLabel,
  type LabelGroup,
  matchesSearch,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createMemo, createSignal, onMount } from 'solid-js';
import { useLabelActions } from '@/label/hooks/useLabelActions.hooks';

/** Una sección de la lista: un grupo (o `null`, las que no tienen) con sus etiquetas. */
export type LabelSectionItem = {
  id: string;
  title: string;
  group: LabelGroup | null;
  labels: CatalogLabel[];
};

/** Con más etiquetas que estas, la lista lleva buscador (ver DESIGN.md). */
export const LABELS_SEARCH_THRESHOLD = 5;

/** Las etiquetas del catálogo repartidas por grupo (las sin grupo, al final) y, para admins, lo que se hace con ellas: crear, editar, borrar y ordenar en grupos. */
export function useLabelsTab() {
  const review = useReview();
  const actions = useLabelActions();
  const load = () => review.labels.load();
  onMount(() => void load());

  const [query, setQuery] = createSignal('');
  const total = () => review.labels.labels().length;
  const searchable = () => total() > LABELS_SEARCH_THRESHOLD;
  const searching = () => searchable() && query().trim() !== '';
  const isAdmin = () => actions.canManage();

  const sections = createMemo<LabelSectionItem[]>(() => {
    const labels = review.labels
      .labels()
      .filter((label) => !searching() || matchesSearch(label.name, query()));
    const groups = review.labels.groups();
    const known = new Set(groups.map((group) => group.id));
    // Un grupo vacío solo lo ve un admin (para renombrarlo o borrarlo), y no mientras busca.
    const grouped: LabelSectionItem[] = groups
      .map((group) => ({
        id: group.id,
        title: group.name,
        group,
        labels: labels.filter((label) => label.groupId === group.id),
      }))
      .filter((section) =>
        section.labels.length > 0 ? true : isAdmin() && !searching(),
      );
    const loose = labels.filter(
      (label) => label.groupId === null || !known.has(label.groupId),
    );
    return loose.length
      ? [
          ...grouped,
          { id: 'none', title: 'Sin grupo', group: null, labels: loose },
        ]
      : grouped;
  });

  const visibleCount = () =>
    sections().reduce((sum, section) => sum + section.labels.length, 0);

  return {
    sections,
    status: review.labels.status,
    retry: () => void load(),
    isAdmin,
    query,
    setQuery,
    searchable,
    noMatch: () => searching() && sections().length === 0,
    summary: () => (searching() ? `${visibleCount()} de ${total()}` : null),
    create: (groupId: string | null) => void actions.createLabel(groupId),
    edit: (label: CatalogLabel) => void actions.editLabel(label.id),
    remove: (label: CatalogLabel) => void actions.removeLabel(label.id),
    createGroup: () => void actions.createGroup(),
    renameGroup: (group: LabelGroup) => void actions.renameGroup(group.id),
    removeGroup: (group: LabelGroup) => void actions.removeGroup(group.id),
  };
}
