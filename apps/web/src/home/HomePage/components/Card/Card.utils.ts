import type {
  CatalogLabel,
  Label,
  LabelGroup,
} from '@colaboradocs/review-core';

/**
 * Las etiquetas de una tarjeta en una línea, agrupadas: «Ejes: Comunicaciones, Salud – Ciclos: Diciembre – Otra».
 * Los grupos salen en el orden del catálogo; las etiquetas sin grupo (o aún sin catálogo), sueltas y al final.
 */
export function labelsLine(
  labels: Label[],
  catalog: CatalogLabel[],
  groups: LabelGroup[],
): string {
  const groupOf = new Map(catalog.map((label) => [label.id, label.groupId]));
  const parts = groups.flatMap((group) => {
    const names = labels
      .filter((label) => groupOf.get(label.id) === group.id)
      .map((label) => label.name);
    return names.length ? [`${group.name}: ${names.join(', ')}`] : [];
  });
  const knownGroups = new Set(groups.map((group) => group.id));
  const loose = labels
    .filter((label) => {
      const groupId = groupOf.get(label.id);
      return !groupId || !knownGroups.has(groupId);
    })
    .map((label) => label.name);
  return [...parts, ...loose].join(' – ');
}
