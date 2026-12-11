import {
  LABEL_COLORS,
  LABEL_PERMISSIONS,
  MAX_LABEL_ASSIGNMENTS,
  MAX_LABEL_DESCRIPTION_LENGTH,
  MAX_LABEL_ICON_LENGTH,
  MAX_LABEL_ROLE_LENGTH,
} from './label.constants';
import type { LabelColorId, LabelPermission } from './label.types';
import type { LabelValidation } from './label.utils';

const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function isObject(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

/** Los permisos de un rol: una lista de permisos del catálogo, sin repetidos (en el orden del catálogo). */
function permissionsFrom(
  value: unknown,
  errors: string[],
): LabelPermission[] | undefined {
  if (!Array.isArray(value)) {
    errors.push('«permissions» tiene que ser una lista.');
    return undefined;
  }
  for (const entry of value) {
    if (!(LABEL_PERMISSIONS as readonly unknown[]).includes(entry)) {
      errors.push('«permissions» trae un permiso que no existe.');
      return undefined;
    }
  }
  return LABEL_PERMISSIONS.filter((permission) => value.includes(permission));
}

/**
 * Valida el cuerpo de crear o cambiar un rol de etiqueta: `{ name?, permissions? }`. Al crear hace falta el
 * nombre (`requireName`); los permisos, si faltan, son ninguno al crear y no se tocan al cambiar.
 */
export function validateLabelRoleInput(
  input: unknown,
  requireName = true,
): LabelValidation<{ name?: string; permissions?: LabelPermission[] }> {
  if (!isObject(input)) {
    return { ok: false, errors: ['El rol tiene que ser un objeto.'] };
  }
  const errors: string[] = [];
  const value: { name?: string; permissions?: LabelPermission[] } = {};
  if (requireName || input.name !== undefined) {
    if (typeof input.name !== 'string' || !input.name.trim()) {
      errors.push('Falta el nombre del rol.');
    } else {
      const name = input.name.trim().replace(/\s+/g, ' ');
      if (name.length > MAX_LABEL_ROLE_LENGTH) {
        errors.push(`El nombre pasa de ${MAX_LABEL_ROLE_LENGTH} caracteres.`);
      } else {
        value.name = name;
      }
    }
  }
  if (input.permissions !== undefined) {
    const permissions = permissionsFrom(input.permissions, errors);
    if (permissions !== undefined) value.permissions = permissions;
  }
  if (!requireName && Object.keys(value).length === 0 && errors.length === 0) {
    errors.push('No hay nada que cambiar.');
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

/** Lo que cambia quien cuida una etiqueta (`label:edit`): lo que venga en el cuerpo; `null` lo quita. */
export type LabelDetailsInput = {
  description?: string | null;
  icon?: string | null;
  color?: LabelColorId | null;
};

const ICON_PATTERN = /^[a-z0-9-]+$/;

/**
 * Valida el cuerpo de cambiar los datos de una etiqueta que cuida quien tiene `label:edit`:
 * `{ description?, icon?, color? }` (al menos uno; texto o id, o `null`/vacío para quitarlo).
 */
export function validateLabelDescriptionInput(
  input: unknown,
): LabelValidation<LabelDetailsInput> {
  if (!isObject(input)) return { ok: false, errors: ['Falta qué cambiar.'] };
  const errors: string[] = [];
  const value: LabelDetailsInput = {};
  if (input.description !== undefined) {
    if (input.description === null) value.description = null;
    else if (typeof input.description !== 'string') {
      errors.push('La descripción tiene que ser texto.');
    } else {
      const description = input.description.trim();
      if (description.length > MAX_LABEL_DESCRIPTION_LENGTH) {
        errors.push(
          `La descripción pasa de ${MAX_LABEL_DESCRIPTION_LENGTH} caracteres.`,
        );
      } else value.description = description || null;
    }
  }
  if (input.icon !== undefined) {
    if (input.icon === null || input.icon === '') value.icon = null;
    else if (
      typeof input.icon !== 'string' ||
      input.icon.length > MAX_LABEL_ICON_LENGTH ||
      !ICON_PATTERN.test(input.icon)
    ) {
      errors.push('El icono no es válido.');
    } else value.icon = input.icon;
  }
  if (input.color !== undefined) {
    if (input.color === null || input.color === '') value.color = null;
    else {
      const color = LABEL_COLORS.find((item) => item.id === input.color);
      if (color) value.color = color.id;
      else errors.push('El color no es válido.');
    }
  }
  if (errors.length === 0 && Object.keys(value).length === 0) {
    errors.push('Falta qué cambiar.');
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

/** Una asignación pedida: el rol y la persona, por id. */
export type AssignmentInput = { roleId: string; personId: string };

/**
 * Valida el cuerpo de poner las asignaciones de una etiqueta: `{ assignments: [{ roleId, personId }] }`
 * (la lista completa; vacía las quita todas). Sin repetidos, de a lo más `MAX_LABEL_ASSIGNMENTS`.
 */
export function validateAssignmentsInput(
  input: unknown,
): LabelValidation<{ assignments: AssignmentInput[] }> {
  if (!isObject(input) || !Array.isArray(input.assignments)) {
    return { ok: false, errors: ['«assignments» tiene que ser una lista.'] };
  }
  const assignments: AssignmentInput[] = [];
  for (const entry of input.assignments) {
    if (
      !isObject(entry) ||
      typeof entry.roleId !== 'string' ||
      typeof entry.personId !== 'string' ||
      !ID_PATTERN.test(entry.roleId) ||
      !ID_PATTERN.test(entry.personId)
    ) {
      return {
        ok: false,
        errors: ['Cada asignación lleva «roleId» y «personId» válidos.'],
      };
    }
    const repeated = assignments.some(
      (item) =>
        item.roleId === entry.roleId && item.personId === entry.personId,
    );
    if (!repeated) {
      assignments.push({ roleId: entry.roleId, personId: entry.personId });
    }
  }
  if (assignments.length > MAX_LABEL_ASSIGNMENTS) {
    return {
      ok: false,
      errors: [`Caben hasta ${MAX_LABEL_ASSIGNMENTS} asignaciones.`],
    };
  }
  return { ok: true, value: { assignments } };
}
