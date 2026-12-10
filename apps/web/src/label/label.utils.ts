import type { CatalogLabel, LabelGroup } from '@colaboradocs/review-core';
import type { FieldErrors } from '@/shared/form/form.types';
import type {
  SelectGroup,
  SelectItem,
} from '@/shared/ui/SelectSheet/SelectSheet.types';

/** Las etiquetas como elementos de la hoja de selección: el grupo de cada una es su sección. */
export function labelItems(labels: CatalogLabel[]): SelectItem[] {
  return labels.map((label) => ({
    id: label.id,
    title: label.name,
    groupId: label.groupId ?? undefined,
  }));
}

/** Los grupos de etiquetas como secciones de la hoja de selección. */
export function labelGroups(groups: LabelGroup[]): SelectGroup[] {
  return groups.map((group) => ({ id: group.id, title: group.name }));
}

/** Los grupos como elementos de una lista de selección (para elegir el grupo de una etiqueta). */
export function groupItems(groups: LabelGroup[]): SelectItem[] {
  return groups.map((group) => ({ id: group.id, title: group.name }));
}

/** Lo que guarda el formulario de una etiqueta: su nombre y su grupo (`null`: sin grupo). */
export type LabelFormValue = { name: string; groupId: string | null };

export type LabelField = 'name';

/** Qué falta para guardar una etiqueta. */
export function labelFormErrors(form: { name: string }): FieldErrors<'name'> {
  return form.name.trim() === ''
    ? { name: 'Escribe el nombre de la etiqueta.' }
    : {};
}

/** Qué falta para guardar un grupo de etiquetas. */
export function groupFormErrors(form: { name: string }): FieldErrors<'name'> {
  return form.name.trim() === ''
    ? { name: 'Escribe el nombre del grupo.' }
    : {};
}
