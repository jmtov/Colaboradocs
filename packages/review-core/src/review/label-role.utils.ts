import {
  LABEL_PERMISSIONS,
  MAX_LABEL_ASSIGNMENTS,
  MAX_LABEL_DESCRIPTION_LENGTH,
  MAX_LABEL_ROLE_LENGTH,
} from './label.constants';
import type { LabelPermission } from './label.types';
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

/** Valida el cuerpo de cambiar la descripción de una etiqueta: `{ description }` (texto, o `null`/vacío para quitarla). */
export function validateLabelDescriptionInput(
  input: unknown,
): LabelValidation<{ description: string | null }> {
  if (!isObject(input) || input.description === undefined) {
    return { ok: false, errors: ['Falta la descripción.'] };
  }
  if (input.description === null) {
    return { ok: true, value: { description: null } };
  }
  if (typeof input.description !== 'string') {
    return { ok: false, errors: ['La descripción tiene que ser texto.'] };
  }
  const description = input.description.trim();
  if (description.length > MAX_LABEL_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      errors: [
        `La descripción pasa de ${MAX_LABEL_DESCRIPTION_LENGTH} caracteres.`,
      ],
    };
  }
  return { ok: true, value: { description: description || null } };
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
