import type {
  Candidate,
  EventGuest,
  Person,
  PersonInput,
} from '@colaboradocs/review-core';
import type { DataCipher } from '@/event/data.crypto';
import { NEW_LINK_VERSION } from '@/event/link-version.constants';

type PersonRow = {
  id: string;
  name_enc: string;
  data_enc: string;
  reviewer_id: string | null;
};

type Contact = Omit<PersonInput, 'name'>;

const PERSON_SELECT = `SELECT p.id, p.name_enc, c.data_enc, p.reviewer_id
  FROM people p JOIN person_contacts c ON c.person_id = p.id`;

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

async function openPerson(cipher: DataCipher, row: PersonRow): Promise<Person> {
  const contact = JSON.parse(
    await cipher.open(row.data_enc, `contact:${row.id}`),
  ) as Contact;
  return {
    id: row.id,
    name: await cipher.open(row.name_enc, `name:${row.id}`),
    ...contact,
    isTeam: row.reviewer_id !== null,
  };
}

async function sealPerson(
  cipher: DataCipher,
  id: string,
  { name, ...contact }: PersonInput,
) {
  return {
    name: await cipher.seal(name, `name:${id}`),
    data: await cipher.seal(JSON.stringify(contact), `contact:${id}`),
    phoneHash: await cipher.fingerprint(contact.phone),
  };
}

/** La lista del evento, descifrada y por nombre. */
export async function listGuests(
  db: D1Database,
  cipher: DataCipher,
  eventId: string,
): Promise<EventGuest[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.name_enc, c.data_enc, p.reviewer_id, x.attended_at
       FROM event_guests x
       JOIN people p ON p.id = x.person_id
       JOIN person_contacts c ON c.person_id = p.id
       WHERE x.event_id = ?`,
    )
    .bind(eventId)
    .all<PersonRow & { attended_at: string | null }>();
  const guests = await Promise.all(
    results.map(async (row) => ({
      ...(await openPerson(cipher, row)),
      attendedAt: row.attended_at,
    })),
  );
  return guests.sort(byName);
}

export async function findPerson(
  db: D1Database,
  cipher: DataCipher,
  id: string,
): Promise<Person | null> {
  const row = await db
    .prepare(`${PERSON_SELECT} WHERE p.id = ?`)
    .bind(id)
    .first<PersonRow>();
  return row ? openPerson(cipher, row) : null;
}

export async function findPeopleByPhone(
  db: D1Database,
  cipher: DataCipher,
  phone: string,
): Promise<Person[]> {
  const { results } = await db
    .prepare(`${PERSON_SELECT} WHERE c.phone_hash = ?`)
    .bind(await cipher.fingerprint(phone))
    .all<PersonRow>();
  return Promise.all(results.map((row) => openPerson(cipher, row)));
}

export async function findPersonIdOfReviewer(
  db: D1Database,
  reviewerId: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT id FROM people WHERE reviewer_id = ?')
    .bind(reviewerId)
    .first<{ id: string }>();
  return row?.id ?? null;
}

/** Enlaza una persona con su acceso, si ninguno de los dos tiene ya otro enlace. */
export async function linkPerson(
  db: D1Database,
  personId: string,
  reviewerId: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE people SET reviewer_id = ?1 WHERE id = ?2 AND reviewer_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM people WHERE reviewer_id = ?1)`,
    )
    .bind(reviewerId, personId)
    .run();
}

/** La persona, su contacto y la constancia de la autorización, en una transacción. */
type NewPersonRows = {
  person: PersonInput;
  reviewerId: string | null;
  actorId: string;
  now: string;
  /** Cuándo autorizó, si no fue ahora (quien se inscribió solo). */
  grantedAt?: string;
  /** Solo se escribe mientras esta inscripción siga pendiente. */
  signupId?: string;
};

/** Las filas de una persona nueva, para escribirlas solas o dentro de otro `batch`. */
export async function newPersonStatements(
  db: D1Database,
  cipher: DataCipher,
  { person, reviewerId, actorId, now, grantedAt, signupId }: NewPersonRows,
): Promise<{ id: string; statements: D1PreparedStatement[] }> {
  const id = crypto.randomUUID();
  const sealed = await sealPerson(cipher, id, person);
  const insert = (table: string, columns: string[], values: unknown[]) => {
    const marks = values.map((_, index) => `?${index + 1}`).join(', ');
    const guard = `?${values.length + 1}`;
    return db
      .prepare(
        `INSERT INTO ${table} (${columns.join(', ')})
         SELECT ${marks}
         WHERE ${guard} IS NULL OR EXISTS (SELECT 1 FROM event_signups WHERE id = ${guard})`,
      )
      .bind(...values, signupId ?? null);
  };
  return {
    id,
    statements: [
      insert(
        'people',
        ['id', 'name_enc', 'reviewer_id', 'created_at'],
        [id, sealed.name, reviewerId, now],
      ),
      insert(
        'person_contacts',
        ['person_id', 'data_enc', 'phone_hash'],
        [id, sealed.data, sealed.phoneHash],
      ),
      insert(
        'person_consents',
        ['id', 'person_id', 'granted_at', 'recorded_by'],
        [crypto.randomUUID(), id, grantedAt ?? now, actorId],
      ),
    ],
  };
}

export async function insertPerson(
  db: D1Database,
  cipher: DataCipher,
  person: PersonInput,
  reviewerId: string | null,
  actorId: string,
  now: string,
): Promise<string> {
  const { id, statements } = await newPersonStatements(db, cipher, {
    person,
    reviewerId,
    actorId,
    now,
  });
  await db.batch(statements);
  return id;
}

export async function updatePerson(
  db: D1Database,
  cipher: DataCipher,
  id: string,
  person: PersonInput,
): Promise<void> {
  const sealed = await sealPerson(cipher, id, person);
  await db.batch([
    db
      .prepare('UPDATE people SET name_enc = ? WHERE id = ?')
      .bind(sealed.name, id),
    db
      .prepare(
        'UPDATE person_contacts SET data_enc = ?, phone_hash = ? WHERE person_id = ?',
      )
      .bind(sealed.data, sealed.phoneHash, id),
  ]);
}

/** Borra los datos de una persona de todas partes (derecho de supresión). */
export async function deletePerson(db: D1Database, id: string): Promise<void> {
  await db.batch(
    ['event_guests', 'person_contacts', 'person_consents']
      .map((table) =>
        db.prepare(`DELETE FROM ${table} WHERE person_id = ?`).bind(id),
      )
      .concat(db.prepare('DELETE FROM people WHERE id = ?').bind(id)),
  );
}

/**
 * A quién se puede invitar. El equipo sale siempre (sus nombres ya son visibles en la app); las demás
 * personas guardadas, solo con `withSaved` (admins): quien marca en la puerta las encuentra por teléfono.
 */
export async function listCandidates(
  db: D1Database,
  cipher: DataCipher,
  withSaved: boolean,
): Promise<Candidate[]> {
  const { results: team } = await db
    .prepare(
      `SELECT r.id, r.name, p.id AS person_id FROM reviewers r
       LEFT JOIN people p ON p.reviewer_id = r.id
       WHERE r.revoked_at IS NULL AND r.is_agent = 0`,
    )
    .all<{ id: string; name: string; person_id: string | null }>();
  // Enlazar a alguien del equipo con sus datos es de admins: a los demás no se les ofrece sin ficha.
  const offered = withSaved ? team : team.filter((row) => row.person_id);
  const candidates: Candidate[] = offered.map((row) => ({
    personId: row.person_id,
    reviewerId: row.id,
    name: row.name,
    detail: null,
  }));
  if (withSaved) {
    const { results } = await db.prepare(PERSON_SELECT).all<PersonRow>();
    for (const row of results) {
      const person = await openPerson(cipher, row);
      const detail = `${person.neighborhood}, ${person.municipality}`;
      const linked = candidates.find((item) => item.personId === person.id);
      if (linked) linked.detail = detail;
      else {
        candidates.push({
          personId: person.id,
          reviewerId: row.reviewer_id,
          name: person.name,
          detail,
        });
      }
    }
  }
  return candidates.sort(byName);
}

/** Las fichas enlazadas con alguien del equipo. */
export async function teamPersonIds(db: D1Database): Promise<Set<string>> {
  const { results } = await db
    .prepare('SELECT id FROM people WHERE reviewer_id IS NOT NULL')
    .all<{ id: string }>();
  return new Set(results.map((row) => row.id));
}

/** El acceso al que está enlazada la persona; `undefined` si no existe. */
export async function reviewerOfPerson(
  db: D1Database,
  id: string,
): Promise<string | null | undefined> {
  const row = await db
    .prepare('SELECT reviewer_id FROM people WHERE id = ?')
    .bind(id)
    .first<{ reviewer_id: string | null }>();
  return row ? row.reviewer_id : undefined;
}

/** Junta dos fichas de la misma persona: la asistencia de `drop` pasa a `keep` y `drop` se borra. */
export async function mergePeople(
  db: D1Database,
  keep: string,
  drop: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO event_guests (event_id, person_id, invited_at, attended_at, attended_by, link_version)
       SELECT event_id, ?1, invited_at, attended_at, attended_by, ${NEW_LINK_VERSION} FROM event_guests WHERE person_id = ?2
       ON CONFLICT (event_id, person_id) DO UPDATE SET
         attended_at = COALESCE(event_guests.attended_at, excluded.attended_at),
         attended_by = COALESCE(event_guests.attended_by, excluded.attended_by)`,
    )
    .bind(keep, drop)
    .run();
  await deletePerson(db, drop);
}
