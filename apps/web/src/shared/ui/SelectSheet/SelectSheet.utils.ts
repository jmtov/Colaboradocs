import { matchesSearch } from '@colaboradocs/review-core';
import type { SelectGroup, SelectItem } from './SelectSheet.types';

/** Cuántos elementos caben sin buscador. */
export const SELECT_SEARCH_THRESHOLD = 5;

export type SelectSection = {
  /** `null` es la sección de lo que no tiene grupo. */
  group: SelectGroup | null;
  items: SelectItem[];
};

/**
 * Los elementos que coinciden con la búsqueda, repartidos por grupo en el orden de `groups`; los que no
 * tienen grupo (o cuyo grupo no existe) van al final. Sin secciones vacías.
 */
export function buildSections(
  items: SelectItem[],
  groups: SelectGroup[],
  query: string,
): SelectSection[] {
  const matching = items.filter((item) =>
    matchesSearch(
      `${item.title} ${item.description ?? ''} ${item.tag ?? ''}`,
      query,
    ),
  );
  const known = new Set(groups.map((group) => group.id));
  const sections: SelectSection[] = groups.map((group) => ({
    group,
    items: matching.filter((item) => item.groupId === group.id),
  }));
  sections.push({
    group: null,
    items: matching.filter((item) => !item.groupId || !known.has(item.groupId)),
  });
  return sections.filter((section) => section.items.length > 0);
}

/** Lo elegido, para el campo de un formulario: los primeros `maxShown` títulos y «+N» por el resto; `empty` si no hay nada. */
export function summarizeSelection(
  items: SelectItem[],
  selected: string[],
  maxShown: number,
  empty: string,
): string {
  const titles = selected
    .map((id) => items.find((item) => item.id === id)?.title)
    .filter((title): title is string => title !== undefined);
  if (titles.length === 0) return empty;
  const shown = titles.slice(0, maxShown).join(', ');
  const rest = titles.length - maxShown;
  return rest > 0 ? `${shown} +${rest}` : shown;
}
