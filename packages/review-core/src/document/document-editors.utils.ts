import { MAX_DOCUMENT_EDITORS } from './document-editors.types';

const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

type EditorsValidation =
  | { ok: true; value: { personIds: string[]; labelIds: string[] } }
  | { ok: false; errors: string[] };

function idsFrom(value: unknown, name: string, errors: string[]): string[] {
  if (!Array.isArray(value)) {
    errors.push(`«${name}» tiene que ser una lista.`);
    return [];
  }
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !ID_PATTERN.test(entry)) {
      errors.push(`«${name}» trae un id que no es válido.`);
      return [];
    }
    if (!ids.includes(entry)) ids.push(entry);
  }
  return ids;
}

/** Valida el cuerpo de poner los editores de un documento: `{ personIds, labelIds }`, la lista completa (vacías: nadie más, solo admins y quien lo creó). */
export function validateEditorsInput(input: unknown): EditorsValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['El cuerpo tiene que ser un objeto.'] };
  }
  const body = input as Record<string, unknown>;
  const errors: string[] = [];
  const personIds = idsFrom(body.personIds, 'personIds', errors);
  const labelIds = idsFrom(body.labelIds, 'labelIds', errors);
  if (
    errors.length === 0 &&
    personIds.length + labelIds.length > MAX_DOCUMENT_EDITORS
  ) {
    errors.push(
      `Caben hasta ${MAX_DOCUMENT_EDITORS} editores entre personas y etiquetas.`,
    );
  }
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: { personIds, labelIds } };
}
