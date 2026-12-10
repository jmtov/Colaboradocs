import { foldText, matchesSearch } from '../shared/search.utils';
import {
  MAX_LABEL_GROUP_LENGTH,
  MAX_LABEL_LENGTH,
  MAX_LABELS_PER_ITEM,
} from './label.constants';
import type { CatalogLabel, LabelGroup } from './label.types';

const LABEL_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export type LabelValidation<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

/** El nombre de una etiqueta, limpio; o `null` y el motivo en `errors`. */
function checkLabelName(value: unknown, errors: string[]): string | null {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push('Falta el nombre de la etiqueta.');
    return null;
  }
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length > MAX_LABEL_LENGTH) {
    errors.push(`El nombre pasa de ${MAX_LABEL_LENGTH} caracteres.`);
    return null;
  }
  return name;
}

/**
 * Valida el cuerpo de crear o cambiar una etiqueta: `{ name?, groupId? }`. `groupId` es el id del grupo
 * o `null` para dejarla sin grupo; ausente, no se toca. Al crear hace falta el nombre (`requireName`).
 */
export function validateLabelInput(
  input: unknown,
  requireName = true,
): LabelValidation<{ name?: string; groupId?: string | null }> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['La etiqueta tiene que ser un objeto.'] };
  }
  const body = input as Record<string, unknown>;
  const errors: string[] = [];
  const value: { name?: string; groupId?: string | null } = {};
  if (requireName || body.name !== undefined) {
    const name = checkLabelName(body.name, errors);
    if (name !== null) value.name = name;
  }
  if (body.groupId !== undefined) {
    if (body.groupId === null) {
      value.groupId = null;
    } else if (
      typeof body.groupId === 'string' &&
      LABEL_ID_PATTERN.test(body.groupId)
    ) {
      value.groupId = body.groupId;
    } else {
      errors.push('«groupId» no es válido.');
    }
  }
  if (!requireName && Object.keys(value).length === 0 && errors.length === 0) {
    errors.push('No hay nada que cambiar.');
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

/** Valida el cuerpo de crear o renombrar un grupo de etiquetas: `{ name }`. */
export function validateLabelGroupInput(
  input: unknown,
): LabelValidation<{ name: string }> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['El grupo tiene que ser un objeto.'] };
  }
  const name = (input as Record<string, unknown>).name;
  if (typeof name !== 'string' || !name.trim()) {
    return { ok: false, errors: ['Falta el nombre del grupo.'] };
  }
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length > MAX_LABEL_GROUP_LENGTH) {
    return {
      ok: false,
      errors: [`El nombre pasa de ${MAX_LABEL_GROUP_LENGTH} caracteres.`],
    };
  }
  return { ok: true, value: { name: clean } };
}

/** Los dos nombres son el mismo sin distinguir mayúsculas ni acentos. */
export function sameLabelName(a: string, b: string): boolean {
  return foldText(a) === foldText(b);
}

/** ¿El nombre lleva todas las palabras de la búsqueda, sin distinguir mayúsculas ni acentos? Una búsqueda vacía lo acepta todo. */
export function matchesLabelQuery(name: string, query: string): boolean {
  return matchesSearch(name, query);
}

/** Una sección del catálogo: un grupo (o `null`, las que no tienen) con sus etiquetas. */
export type LabelSection = {
  group: LabelGroup | null;
  labels: CatalogLabel[];
};

/**
 * Las etiquetas por grupo, en el orden que traen los grupos y, al final, las que no tienen. Un grupo sin
 * etiquetas no sale. Dentro de cada sección se conserva el orden de `labels`. Una etiqueta cuyo grupo no
 * está en `groups` (borrado hace un momento) cuenta como sin grupo.
 */
export function groupLabels(
  labels: CatalogLabel[],
  groups: LabelGroup[],
): LabelSection[] {
  const known = new Set(groups.map((group) => group.id));
  const sections: LabelSection[] = groups
    .map((group) => ({
      group,
      labels: labels.filter((label) => label.groupId === group.id),
    }))
    .filter((section) => section.labels.length > 0);
  const loose = labels.filter(
    (label) => label.groupId === null || !known.has(label.groupId),
  );
  if (loose.length > 0) sections.push({ group: null, labels: loose });
  return sections;
}

/**
 * Los ids de etiqueta que vienen en un cuerpo (`labelIds`): una lista de ids con forma válida,
 * sin repetidos, de a lo más `MAX_LABELS_PER_ITEM`. Si algo falla, el motivo va en `errors` y
 * devuelve `undefined`.
 */
export function labelIdsFrom(
  value: unknown,
  errors: string[],
): string[] | undefined {
  if (!Array.isArray(value)) {
    errors.push('«labelIds» tiene que ser una lista.');
    return undefined;
  }
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !LABEL_ID_PATTERN.test(entry)) {
      errors.push('«labelIds» trae un id que no es válido.');
      return undefined;
    }
    if (!ids.includes(entry)) ids.push(entry);
  }
  if (ids.length > MAX_LABELS_PER_ITEM) {
    errors.push(`Caben hasta ${MAX_LABELS_PER_ITEM} etiquetas.`);
    return undefined;
  }
  return ids;
}

/** Valida el cuerpo de poner las etiquetas de un documento o una presentación: `{ labelIds }` (la lista completa; vacía las quita). */
export function validateLabelIdsInput(
  input: unknown,
): LabelValidation<{ labelIds: string[] }> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['El cuerpo tiene que ser un objeto.'] };
  }
  const errors: string[] = [];
  const labelIds = labelIdsFrom(
    (input as Record<string, unknown>).labelIds,
    errors,
  );
  return labelIds === undefined
    ? { ok: false, errors }
    : { ok: true, value: { labelIds } };
}
