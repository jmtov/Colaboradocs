import {
  type CatalogLabel,
  type LabelGroup,
  matchesSearch,
} from '@colaboradocs/review-core';
import { ConfirmSheet, useOverlay, useReview } from '@colaboradocs/review-ui';
import { createMemo, createSignal, onMount } from 'solid-js';
import LabelGroupSheet from '@/shared/ui/LabelGroupSheet/LabelGroupSheet';
import LabelSheet from '@/shared/ui/LabelSheet/LabelSheet';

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
  const overlay = useOverlay();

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

  async function report(
    outcome: Promise<{ ok: boolean; message?: string }>,
  ): Promise<void> {
    const result = await outcome;
    if (!result.ok && result.message) review.flash(result.message);
  }

  async function create(groupId: string | null) {
    const result = await overlay.sheet(LabelSheet, {
      groups: review.labels.groups(),
      groupId,
    });
    if (result) await report(review.labels.create(result.name, result.groupId));
  }

  async function edit(label: CatalogLabel) {
    const result = await overlay.sheet(LabelSheet, {
      label,
      groups: review.labels.groups(),
    });
    if (!result) return;
    // Solo lo que cambió: renombrar no toca el grupo ni al revés.
    const change = {
      ...(result.name !== label.name ? { name: result.name } : {}),
      ...(result.groupId !== label.groupId ? { groupId: result.groupId } : {}),
    };
    if (Object.keys(change).length > 0) {
      await report(review.labels.update(label.id, change));
    }
  }

  async function remove(label: CatalogLabel) {
    const confirmed = await overlay.sheet(ConfirmSheet, {
      title: `Eliminar «${label.name}»`,
      message:
        'Las tareas, documentos y presentaciones que la llevan no se borran: se quedan sin ella.',
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (confirmed === true) await report(review.labels.remove(label.id));
  }

  async function createGroup() {
    const name = await overlay.sheet(LabelGroupSheet, {});
    if (name) await report(review.labels.createGroup(name));
  }

  async function renameGroup(group: LabelGroup) {
    const name = await overlay.sheet(LabelGroupSheet, { group });
    if (name && name !== group.name) {
      await report(review.labels.renameGroup(group.id, name));
    }
  }

  async function removeGroup(group: LabelGroup) {
    const confirmed = await overlay.sheet(ConfirmSheet, {
      title: `Eliminar el grupo «${group.name}»`,
      message: 'Sus etiquetas no se borran: se quedan sin grupo.',
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (confirmed === true) {
      await report(review.labels.removeGroup(group.id));
    }
  }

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
    create: (groupId: string | null) => void create(groupId),
    edit: (label: CatalogLabel) => void edit(label),
    remove: (label: CatalogLabel) => void remove(label),
    createGroup: () => void createGroup(),
    renameGroup: (group: LabelGroup) => void renameGroup(group),
    removeGroup: (group: LabelGroup) => void removeGroup(group),
  };
}
