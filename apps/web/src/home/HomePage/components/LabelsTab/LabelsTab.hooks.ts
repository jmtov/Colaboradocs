import type { CatalogLabel } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createMemo, onMount } from 'solid-js';

/** Las etiquetas del catálogo repartidas por grupo (las sin grupo, al final). */
export function useLabelsTab() {
  const review = useReview();
  const load = () => review.labels.load();
  onMount(() => void load());

  const sections = createMemo(() => {
    const labels = review.labels.labels();
    const byGroup = (groupId: string | null): CatalogLabel[] =>
      labels.filter((label) => (label.groupId ?? null) === groupId);
    const grouped = review.labels.groups().map((group) => ({
      id: group.id,
      title: group.name,
      labels: byGroup(group.id),
    }));
    const loose = byGroup(null);
    const all = loose.length
      ? [...grouped, { id: 'none', title: 'Sin grupo', labels: loose }]
      : grouped;
    return all.filter((section) => section.labels.length > 0);
  });

  return {
    sections,
    status: review.labels.status,
    retry: () => void load(),
  };
}
