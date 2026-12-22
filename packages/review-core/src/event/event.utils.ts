import { isIsoDate } from '../shared/date.utils';
import { slugify } from '../shared/slug.utils';
import {
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_GUESTS_AT_ONCE,
  MAX_EVENT_LINK_LENGTH,
  MAX_EVENT_NAME_LENGTH,
  MAX_EVENT_PLACE_LENGTH,
  MAX_EVENT_SLUG_LENGTH,
  MAX_GUEST_TEXT_LENGTH,
  MAX_GUESTS_PER_BATCH,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
} from './event.constants';
import type {
  EventInput,
  EventMaterial,
  GuestPatch,
  NewGuest,
  PersonInput,
} from './event.types';

export type EventValidation<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function asObject(input: unknown): Record<string, unknown> | null {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : null;
}

/** Texto recortado y sin espacios dobles; anota el error si falta o se pasa. */
function textFrom(
  value: unknown,
  label: string,
  max: number,
  errors: string[],
): string {
  const text =
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!text) errors.push(`Falta ${label}.`);
  else if (text.length > max) {
    errors.push(`${label} pasa de ${max} caracteres.`);
  }
  return text;
}

/** El teléfono como solo dígitos, sin el 57 de Colombia; null si no parece un teléfono. */
export function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[\d\s()+.-]+$/.test(value)) return null;
  let digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('57')) digits = digits.slice(2);
  return digits.length >= MIN_PHONE_DIGITS && digits.length <= MAX_PHONE_DIGITS
    ? digits
    : null;
}

/** El enlace con `https://` si venía sin esquema; vacío si no hay; null si no es un enlace web. */
export function normalizeLink(value: unknown): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return '';
  if (/\s/.test(text) || text.length > MAX_EVENT_LINK_LENGTH) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  return /^https?:\/\/[^/]+\.[^/]+/i.test(full) ? full : null;
}

function idList(
  value: unknown,
  label: string,
  max: number,
  errors: string[],
): string[] {
  if (value === undefined) return [];
  if (
    !Array.isArray(value) ||
    value.length > max ||
    !value.every((id) => typeof id === 'string' && ID_PATTERN.test(id))
  ) {
    errors.push(`${label} no es una lista válida.`);
    return [];
  }
  return [...new Set(value as string[])];
}

export function eventSlug(text: string): string {
  return slugify(text).slice(0, MAX_EVENT_SLUG_LENGTH).replace(/-+$/, '');
}

export function validateEventInput(
  input: unknown,
): EventValidation<EventInput> {
  const body = asObject(input);
  if (!body)
    return { ok: false, errors: ['El cuerpo tiene que ser un objeto.'] };
  const errors: string[] = [];
  const name = textFrom(body.name, 'el nombre', MAX_EVENT_NAME_LENGTH, errors);
  const date = isIsoDate(body.date) ? body.date : '';
  if (!date) errors.push('La fecha no es válida.');
  const time = typeof body.time === 'string' ? body.time : '';
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    errors.push('La hora no es válida.');
  }
  const link = normalizeLink(body.link);
  if (link === null) errors.push('El enlace no es válido.');
  const place =
    typeof body.place === 'string'
      ? body.place.trim().replace(/\s+/g, ' ')
      : '';
  if (place.length > MAX_EVENT_PLACE_LENGTH) {
    errors.push(`El lugar pasa de ${MAX_EVENT_PLACE_LENGTH} caracteres.`);
  }
  if (!place && link === '') errors.push('Falta el lugar o el enlace.');
  const description =
    typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > MAX_EVENT_DESCRIPTION_LENGTH) {
    errors.push(
      `La descripción pasa de ${MAX_EVENT_DESCRIPTION_LENGTH} caracteres.`,
    );
  }
  const labelIds = idList(body.labelIds, 'Las etiquetas', 30, errors);
  const guestIds = idList(
    body.guestIds,
    'Los invitados',
    MAX_EVENT_GUESTS_AT_ONCE,
    errors,
  );
  return errors.length > 0
    ? { ok: false, errors }
    : {
        ok: true,
        value: {
          name,
          date,
          time,
          place,
          link: link ?? '',
          description,
          slug: typeof body.slug === 'string' ? eventSlug(body.slug) : '',
          labelIds,
          guestIds,
        },
      };
}

const TEXT_FIELDS = [
  ['name', 'el nombre'],
  ['neighborhood', 'el barrio o vereda'],
  ['municipality', 'el municipio'],
] as const;

function phoneFrom(value: unknown, errors: string[]): string {
  const phone = normalizePhone(value);
  if (!phone) errors.push('El teléfono no es válido.');
  return phone ?? '';
}

export function validatePersonInput(
  input: unknown,
): EventValidation<PersonInput> {
  const body = asObject(input);
  if (!body) return { ok: false, errors: ['Faltan los datos de la persona.'] };
  const errors: string[] = [];
  const [name, neighborhood, municipality] = TEXT_FIELDS.map(([key, label]) =>
    textFrom(body[key], label, MAX_GUEST_TEXT_LENGTH, errors),
  ) as [string, string, string];
  const phone = phoneFrom(body.phone, errors);
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: { name, phone, neighborhood, municipality } };
}

/** Varias personas nuevas de una vez, con la autorización de datos de todas (todo o nada). */
export function validateGuestBatch(
  input: unknown,
): EventValidation<PersonInput[]> {
  const body = asObject(input);
  if (!body)
    return { ok: false, errors: ['El cuerpo tiene que ser un objeto.'] };
  const list = body.people;
  if (!Array.isArray(list) || list.length === 0) {
    return { ok: false, errors: ['Falta la lista de personas.'] };
  }
  if (list.length > MAX_GUESTS_PER_BATCH) {
    return {
      ok: false,
      errors: [`Hasta ${MAX_GUESTS_PER_BATCH} personas por vez.`],
    };
  }
  if (body.consent !== true) {
    return { ok: false, errors: ['Falta la autorización de datos.'] };
  }
  const people: PersonInput[] = [];
  const errors: string[] = [];
  list.forEach((item, index) => {
    const checked = validatePersonInput(item);
    if (checked.ok) people.push(checked.value);
    else
      errors.push(...checked.errors.map((e) => `Persona ${index + 1}: ${e}`));
  });
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: people };
}

export function validateNewGuest(input: unknown): EventValidation<NewGuest> {
  const body = asObject(input);
  if (!body)
    return { ok: false, errors: ['El cuerpo tiene que ser un objeto.'] };
  const attended = body.attended === true;
  const reviewerId =
    typeof body.reviewerId === 'string' ? body.reviewerId : undefined;
  if (reviewerId !== undefined && !ID_PATTERN.test(reviewerId)) {
    return { ok: false, errors: ['La persona del equipo no es válida.'] };
  }
  if (typeof body.personId === 'string') {
    return ID_PATTERN.test(body.personId)
      ? { ok: true, value: { personId: body.personId, reviewerId, attended } }
      : { ok: false, errors: ['La persona no es válida.'] };
  }
  const person = validatePersonInput(body.person);
  if (!person.ok) return person;
  if (body.consent !== true) {
    return { ok: false, errors: ['Falta la autorización de datos.'] };
  }
  return {
    ok: true,
    value: {
      person: person.value,
      consent: true,
      sharedPhone: body.sharedPhone === true,
      reviewerId,
      attended,
    },
  };
}

export function validateGuestPatch(
  input: unknown,
): EventValidation<GuestPatch> {
  const body = asObject(input);
  if (!body)
    return { ok: false, errors: ['El cuerpo tiene que ser un objeto.'] };
  const errors: string[] = [];
  const patch: GuestPatch = {};
  if (body.attended !== undefined) {
    if (typeof body.attended === 'boolean') patch.attended = body.attended;
    else errors.push('«attended» tiene que ser verdadero o falso.');
  }
  for (const [key, label] of TEXT_FIELDS) {
    if (body[key] !== undefined) {
      patch[key] = textFrom(body[key], label, MAX_GUEST_TEXT_LENGTH, errors);
    }
  }
  if (body.phone !== undefined) patch.phone = phoneFrom(body.phone, errors);
  if (errors.length === 0 && Object.keys(patch).length === 0) {
    errors.push('No hay nada que cambiar.');
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: patch };
}

export function validateMaterial(
  body: unknown,
): EventValidation<EventMaterial> {
  const { kind, id } = (body ?? {}) as Partial<EventMaterial>;
  return (kind === 'document' || kind === 'deck') &&
    typeof id === 'string' &&
    id
    ? { ok: true, value: { kind, id } }
    : { ok: false, errors: ['Falta el documento o la presentación.'] };
}
