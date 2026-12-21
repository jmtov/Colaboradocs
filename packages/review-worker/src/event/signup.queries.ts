import type { Invite, PersonInput, Signup } from '@colaboradocs/review-core';
import type { DataCipher } from '@/event/data.crypto';
import { findPeopleByPhone } from '@/event/person.queries';

export async function setSignupOpen(
  db: D1Database,
  eventId: string,
  open: boolean,
): Promise<void> {
  await db
    .prepare('UPDATE events SET signup_open = ? WHERE id = ?')
    .bind(open ? 1 : 0, eventId)
    .run();
}

export async function isSignupOpen(
  db: D1Database,
  eventId: string,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT signup_open FROM events WHERE id = ?')
    .bind(eventId)
    .first<{ signup_open: number }>();
  return row?.signup_open === 1;
}

/** El evento, por su dirección o su id, si hoy se puede inscribir en él. */
export async function findOpenEvent(
  db: D1Database,
  key: string,
  today: string,
): Promise<{ id: string; name: string } | null> {
  return db
    .prepare(
      'SELECT id, name FROM events WHERE (id = ?1 OR slug = ?1) AND signup_open = 1 AND date >= ?2',
    )
    .bind(key, today)
    .first<{ id: string; name: string }>();
}

/** Lo que no se aprobó a tiempo se borra. */
export async function purgeSignups(
  db: D1Database,
  today: string,
): Promise<void> {
  await db
    .prepare(
      'DELETE FROM event_signups WHERE event_id IN (SELECT id FROM events WHERE date < ?)',
    )
    .bind(today)
    .run();
}

/**
 * Anota el envío y dice cuántos lleva esa conexión, contándolo. Anotar antes de contar: así varios
 * envíos a la vez no pasan todos por el mismo hueco.
 */
export async function recordAttempt(
  db: D1Database,
  ip: string,
  now: string,
  since: string,
  forgetBefore: string,
): Promise<number> {
  await db.batch([
    db
      .prepare('DELETE FROM signup_attempts WHERE created_at < ?')
      .bind(forgetBefore),
    db
      .prepare('INSERT INTO signup_attempts (ip, created_at) VALUES (?, ?)')
      .bind(ip, now),
  ]);
  const row = await db
    .prepare(
      'SELECT COUNT(*) AS total FROM signup_attempts WHERE ip = ? AND created_at > ?',
    )
    .bind(ip, since)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

/** Guarda la inscripción si queda cupo; dice si se guardó. */
export async function insertSignup(
  db: D1Database,
  cipher: DataCipher,
  eventId: string,
  person: PersonInput,
  now: string,
  maxPending: number,
): Promise<boolean> {
  const id = crypto.randomUUID();
  const { meta } = await db
    .prepare(
      `INSERT INTO event_signups (id, event_id, data_enc, phone_hash, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE (SELECT COUNT(*) FROM event_signups WHERE event_id = ?2) < ?6`,
    )
    .bind(
      id,
      eventId,
      await cipher.seal(JSON.stringify(person), `signup:${id}`),
      await cipher.fingerprint(person.phone),
      now,
      maxPending,
    )
    .run();
  return meta.changes > 0;
}

type SignupRow = { id: string; data_enc: string; created_at: string };

async function openSignup(
  db: D1Database,
  cipher: DataCipher,
  row: SignupRow,
): Promise<Signup> {
  const person = JSON.parse(
    await cipher.open(row.data_enc, `signup:${row.id}`),
  ) as PersonInput;
  const known = await findPeopleByPhone(db, cipher, person.phone);
  return {
    ...person,
    id: row.id,
    createdAt: row.created_at,
    known: known.map(({ id, name, neighborhood }) => ({
      id,
      name,
      neighborhood,
    })),
  };
}

export async function listSignups(
  db: D1Database,
  cipher: DataCipher,
  eventId: string,
): Promise<Signup[]> {
  const { results } = await db
    .prepare(
      'SELECT id, data_enc, created_at FROM event_signups WHERE event_id = ? ORDER BY created_at',
    )
    .bind(eventId)
    .all<SignupRow>();
  return Promise.all(results.map((row) => openSignup(db, cipher, row)));
}

export async function findSignup(
  db: D1Database,
  cipher: DataCipher,
  eventId: string,
  id: string,
): Promise<Signup | null> {
  const row = await db
    .prepare(
      'SELECT id, data_enc, created_at FROM event_signups WHERE id = ? AND event_id = ?',
    )
    .bind(id, eventId)
    .first<SignupRow>();
  return row ? openSignup(db, cipher, row) : null;
}

export async function deleteSignup(
  db: D1Database,
  eventId: string,
  id: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM event_signups WHERE id = ? AND event_id = ?')
    .bind(id, eventId)
    .run();
}

async function signature(
  cipher: DataCipher,
  eventId: string,
  personId: string,
  version: number,
): Promise<string> {
  const value = await cipher.fingerprint(
    `invite:${eventId}:${personId}:${version}`,
  );
  return value.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function linkVersion(
  db: D1Database,
  eventId: string,
  personId: string,
): Promise<number | null> {
  const row = await db
    .prepare(
      'SELECT link_version FROM event_guests WHERE event_id = ? AND person_id = ?',
    )
    .bind(eventId, personId)
    .first<{ link_version: number }>();
  return row?.link_version ?? null;
}

/** El enlace personal de quien está invitado; se puede volver a pedir las veces que haga falta. */
export async function inviteToken(
  db: D1Database,
  cipher: DataCipher,
  eventId: string,
  personId: string,
): Promise<string | null> {
  const version = await linkVersion(db, eventId, personId);
  if (version === null) return null;
  const signed = await signature(cipher, eventId, personId, version);
  return `${eventId}.${personId}.${signed}`;
}

export async function revokeInvite(
  db: D1Database,
  eventId: string,
  personId: string,
): Promise<void> {
  await db
    .prepare(
      'UPDATE event_guests SET link_version = link_version + 1 WHERE event_id = ? AND person_id = ?',
    )
    .bind(eventId, personId)
    .run();
}

/** El evento de un enlace vigente: firmado, sin anular, con la persona aún invitada y sin pasar la fecha. */
export async function findInvite(
  db: D1Database,
  cipher: DataCipher,
  token: string,
  today: string,
): Promise<Invite | null> {
  const [eventId = '', personId = '', signed = ''] = token.split('.');
  // La firma lleva la versión: un enlace anulado deja de coincidir.
  const current = await linkVersion(db, eventId, personId);
  if (current === null) return null;
  if (signed !== (await signature(cipher, eventId, personId, current))) {
    return null;
  }
  return db
    .prepare(
      'SELECT name, date, time, place, link, description FROM events WHERE id = ? AND date >= ?',
    )
    .bind(eventId, today)
    .first<Invite>();
}
