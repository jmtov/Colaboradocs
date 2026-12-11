import type {
  CatalogLabel,
  LabelColorId,
  LabelGroup,
  LabelPermission,
} from '@colaboradocs/review-core';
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

/** Lo que guarda el formulario de una etiqueta: su nombre y su grupo (`null`: sin grupo), la descripción y quién tiene cada rol. Solo cuentan los campos que el formulario muestra a quien lo usa. */
export type LabelFormValue = {
  name: string;
  groupId: string | null;
  description: string;
  /** Nombre del icono (`LABEL_ICONS`) y id del color (`LABEL_COLORS`); `null`: sin icono o sin color. */
  icon: string | null;
  color: LabelColorId | null;
  assignments: AssignmentsFormValue;
};

/** Qué campos de la etiqueta ve (y puede cambiar) quien abre el formulario. */
export type LabelFormFields = {
  /** Nombre y grupo: de quien administra etiquetas. */
  name: boolean;
  /** La descripción, el icono y el color: de quien tiene `label:edit` en la etiqueta. */
  description: boolean;
  /** Quién tiene cada rol: de quien tiene `label:assign` en la etiqueta. */
  assignments: boolean;
};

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

/** Lo que guarda el formulario de responsables: una lista de personas por cada rol (id del rol → ids de personas). */
export type AssignmentsFormValue = Record<string, string[]>;

/** Las asignaciones de la etiqueta como las pide la API: una por persona y rol. */
export function assignmentsToList(
  value: AssignmentsFormValue,
): { roleId: string; personId: string }[] {
  return Object.entries(value).flatMap(([roleId, personIds]) =>
    personIds.map((personId) => ({ roleId, personId })),
  );
}

/** Las asignaciones que ya tiene la etiqueta, agrupadas por rol (el formulario edita una lista por rol). */
export function assignmentsByRole(
  assignments: { roleId: string; person: { id: string } }[],
): AssignmentsFormValue {
  const result: AssignmentsFormValue = {};
  for (const assignment of assignments) {
    const list = result[assignment.roleId] ?? [];
    list.push(assignment.person.id);
    result[assignment.roleId] = list;
  }
  return result;
}

/** Lo que guarda el formulario de un rol de etiqueta: su nombre y los permisos que da dentro de la etiqueta. */
export type LabelRoleFormValue = {
  name: string;
  permissions: LabelPermission[];
};

/** Qué falta para guardar un rol de etiqueta. */
export function roleFormErrors(form: { name: string }): FieldErrors<'name'> {
  return form.name.trim() === '' ? { name: 'Escribe el nombre del rol.' } : {};
}

/** Qué hace cada permiso de un rol de etiqueta, para quien lo elige. */
export const LABEL_PERMISSION_ITEMS: SelectItem[] = [
  {
    id: 'label:edit',
    title: 'Editar la descripción',
    description: 'Cambia de qué trata la etiqueta.',
  },
  {
    id: 'label:assign',
    title: 'Cambiar responsables',
    description: 'Cambia quién tiene qué rol en la etiqueta.',
  },
  {
    id: 'label:tasks',
    title: 'Gestionar las tareas',
    description:
      'Crea, asigna, reasigna, edita y ordena las tareas que llevan la etiqueta.',
  },
  {
    id: 'label:content',
    title: 'Gestionar los documentos',
    description: 'Crea documentos ya con la etiqueta.',
  },
];

/** Los permisos de un rol, en palabras («Editar la descripción, Cambiar responsables»); «Solo figura» si no da ninguno. */
export function describePermissions(permissions: LabelPermission[]): string {
  const titles = LABEL_PERMISSION_ITEMS.filter((item) =>
    permissions.some((permission) => permission === item.id),
  ).map((item) => item.title);
  return titles.length > 0 ? titles.join(', ') : 'Solo figura';
}

/** ¿Las dos listas de asignaciones son la misma, sin importar el orden? */
export function sameAssignments(
  a: AssignmentsFormValue,
  b: AssignmentsFormValue,
): boolean {
  const key = (value: AssignmentsFormValue) =>
    assignmentsToList(value)
      .map((item) => `${item.roleId}:${item.personId}`)
      .sort()
      .join('|');
  return key(a) === key(b);
}
