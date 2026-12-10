import { can } from '@colaboradocs/review-core';
import { useOverlay, useReview } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import LabelGroupSheet from '@/shared/ui/LabelGroupSheet/LabelGroupSheet';
import LabelSheet from '@/shared/ui/LabelSheet/LabelSheet';
import type { LabelsSheetProps } from './LabelsSheet.types';

/** Las etiquetas elegidas en la hoja (parten de las que ya lleva), el catálogo (que un admin puede ampliar desde aquí) y cómo terminarla. */
export function useLabelsSheet(props: LabelsSheetProps) {
  const review = useReview();
  const overlay = useOverlay();
  const [labels, setLabels] = createSignal(props.labels);
  const [groups, setGroups] = createSignal(props.groups);
  // Solo cuentan las que siguen en el catálogo: una borrada no se vuelve a guardar.
  const inCatalog = (ids: string[]) =>
    ids.filter((id) => props.labels.some((label) => label.id === id));
  const [selected, setSelected] = createSignal(inCatalog(props.current));

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;
  const canCreate = () => {
    const reviewer = me();
    return reviewer !== undefined && can(reviewer, 'labels:admin');
  };

  /** Tras un cambio del catálogo, la hoja muestra lo que quedó. */
  function refresh() {
    setLabels(review.labels.labels());
    setGroups(review.labels.groups());
  }

  async function report(outcome: Promise<{ ok: boolean; message?: string }>) {
    const result = await outcome;
    if (!result.ok && result.message) review.flash(result.message);
    return result.ok;
  }

  async function createLabel() {
    const result = await overlay.sheet(LabelSheet, { groups: groups() });
    if (!result) return;
    const known = new Set(labels().map((label) => label.id));
    if (!(await report(review.labels.create(result.name, result.groupId)))) {
      refresh();
      return;
    }
    refresh();
    // La nueva queda elegida (si cabe).
    const created = labels().find((label) => !known.has(label.id));
    if (created) setSelected((ids) => [...ids, created.id]);
  }

  async function createGroup() {
    const name = await overlay.sheet(LabelGroupSheet, {});
    if (!name) return;
    await report(review.labels.createGroup(name));
    refresh();
  }

  return {
    labels,
    groups,
    selected,
    setSelected,
    canCreate,
    createLabel: () => void createLabel(),
    createGroup: () => void createGroup(),
    clear: () => setSelected([]),
    save: () => props.close(selected()),
  };
}
