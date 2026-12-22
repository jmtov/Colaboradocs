import type {
  EventDetail,
  EventFields,
  EventInput,
  EventListItem,
  EventMaterial,
  GuestPatch,
} from '@colaboradocs/review-core';
import { editableFilter } from '@/access/editors.queries';
import type { DataCipher } from '@/event/data.crypto';
import { NEW_LINK_VERSION } from '@/event/link-version.constants';
import { listGuests } from '@/event/person.queries';
import { isSignupOpen, listSignups } from '@/event/signup.queries';
import { freeSlug } from '@/event/slug.queries';
import { auditStatements } from '@/shared/audit.queries';
import { labelsByItem, setItemLabelsStatements } from '@/shared/label.queries';

type Viewer = { id: string; isAdmin: boolean; isAgent?: boolean };

const EVENT_SELECT = `SELECT g.id, g.name, g.date, g.time, g.place, g.link, g.description,
  COALESCE(g.slug, '') AS slug,
  (SELECT COUNT(*) FROM event_guests x WHERE x.event_id = g.id) AS invited,
  (SELECT COUNT(*) FROM event_guests x WHERE x.event_id = g.id AND x.attended_at IS NOT NULL) AS attended
  FROM events g`;

/**
 * Los eventos que ve esa persona: un admin (y el agente, que solo ve los datos del evento), todos;
 * el resto, los que marca. Los más nuevos primero.
 */
export async function listEvents(
  db: D1Database,
  viewer: Viewer,
): Promise<EventListItem[]> {
  const filter =
    viewer.isAdmin || viewer.isAgent
      ? null
      : editableFilter('event', 'g.id', viewer.id);
  const { results } = await db
    .prepare(
      `${EVENT_SELECT} ${filter ? `WHERE ${filter.sql}` : ''} ORDER BY g.date DESC, g.time DESC, g.created_at DESC`,
    )
    .bind(...(filter?.binds ?? []))
    .all<Omit<EventListItem, 'labels'>>();
  const labels = await labelsByItem(db, 'event');
  return results.map((event) => ({
    ...event,
    labels: labels.get(event.id) ?? [],
  }));
}

export async function eventExists(
  db: D1Database,
  id: string,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS found FROM events WHERE id = ?')
    .bind(id)
    .first();
  return row !== null;
}

export async function findEvent(
  db: D1Database,
  cipher: DataCipher,
  id: string,
): Promise<EventDetail | null> {
  const event = await db
    .prepare(`${EVENT_SELECT} WHERE g.id = ?`)
    .bind(id)
    .first<Omit<EventListItem, 'labels'>>();
  if (!event) return null;
  const labels = await labelsByItem(db, 'event', [id]);
  return {
    ...event,
    labels: labels.get(id) ?? [],
    guests: await listGuests(db, cipher, id),
    materials: await listMaterials(db, id),
    signupOpen: await isSignupOpen(db, id),
    signups: await listSignups(db, cipher, id),
  };
}

const fieldValues = (event: EventFields) => [
  event.name,
  event.date,
  event.time,
  event.place,
  event.link,
  event.description,
];

/** El evento con sus etiquetas y sus primeros invitados, en una sola transacción. */
export async function insertEvent(
  db: D1Database,
  event: EventInput,
  actorId: string,
  now: string,
): Promise<string> {
  const id = crypto.randomUUID();
  const slug = event.slug || (await freeSlug(db, event.name, event.date, id));
  await db.batch([
    db
      .prepare(
        'INSERT INTO events (name, date, time, place, link, description, slug, id, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(...fieldValues(event), slug, id, now, actorId),
    ...setItemLabelsStatements(db, 'event', id, event.labelIds),
    ...(event.guestIds ?? []).map((personId) =>
      // Solo quienes existen: un id que ya se borró se ignora.
      db
        .prepare(
          `INSERT OR IGNORE INTO event_guests (event_id, person_id, invited_at, link_version)
           SELECT ?, id, ?, ${NEW_LINK_VERSION} FROM people WHERE id = ?`,
        )
        .bind(id, now, personId),
    ),
  ]);
  return id;
}

export async function updateEvent(
  db: D1Database,
  id: string,
  event: EventInput,
): Promise<void> {
  const slug = event.slug || (await freeSlug(db, event.name, event.date, id));
  await db.batch([
    db
      .prepare(
        'UPDATE events SET name = ?, date = ?, time = ?, place = ?, link = ?, description = ?, slug = ? WHERE id = ?',
      )
      .bind(...fieldValues(event), slug, id),
    ...setItemLabelsStatements(db, 'event', id, event.labelIds),
  ]);
}

/** Borra el evento y quién marcaba; las personas se quedan (sirven para otros eventos). */
export async function deleteEvent(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM event_guests WHERE event_id = ?').bind(id),
    db.prepare('DELETE FROM event_signups WHERE event_id = ?').bind(id),
    db
      .prepare(
        "DELETE FROM resource_editors WHERE resource_type = 'event' AND resource_id = ?",
      )
      .bind(id),
    db
      .prepare("DELETE FROM item_labels WHERE kind = 'event' AND item_id = ?")
      .bind(id),
    db.prepare('DELETE FROM events WHERE id = ?').bind(id),
  ]);
}

/** Invitar dos veces no duplica; marcar no se deshace por volver a invitar. */
export async function addGuest(
  db: D1Database,
  eventId: string,
  personId: string,
  attended: boolean,
  actorId: string,
  now: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO event_guests (event_id, person_id, invited_at, attended_at, attended_by, link_version)
       VALUES (?, ?, ?, ?, ?, ${NEW_LINK_VERSION})
       ON CONFLICT (event_id, person_id) DO UPDATE SET
         attended_at = COALESCE(attended_at, excluded.attended_at),
         attended_by = COALESCE(attended_by, excluded.attended_by)`,
    )
    .bind(
      eventId,
      personId,
      now,
      attended ? now : null,
      attended ? actorId : null,
    )
    .run();
}

export async function isGuest(
  db: D1Database,
  eventId: string,
  personId: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT 1 AS found FROM event_guests WHERE event_id = ? AND person_id = ?',
    )
    .bind(eventId, personId)
    .first();
  return row !== null;
}

export async function patchGuest(
  db: D1Database,
  eventId: string,
  personId: string,
  patch: GuestPatch,
  actorId: string,
  now: string,
): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  if (patch.attended !== undefined) {
    // Marcar de nuevo conserva la primera hora y quién la puso.
    const sql = patch.attended
      ? 'UPDATE event_guests SET attended_at = COALESCE(attended_at, ?), attended_by = COALESCE(attended_by, ?) WHERE event_id = ? AND person_id = ?'
      : 'UPDATE event_guests SET attended_at = NULL, attended_by = NULL WHERE event_id = ? AND person_id = ?';
    const binds = patch.attended
      ? [now, actorId, eventId, personId]
      : [eventId, personId];
    statements.push(db.prepare(sql).bind(...binds));
  }
  if (statements.length > 0) await db.batch(statements);
}

export async function removeGuest(
  db: D1Database,
  eventId: string,
  personId: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM event_guests WHERE event_id = ? AND person_id = ?')
    .bind(eventId, personId)
    .run();
}

/** Invita a quienes estaban invitados en otro evento (sin marcar asistencia). */
export async function inviteFromEvent(
  db: D1Database,
  eventId: string,
  fromEventId: string,
  now: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO event_guests (event_id, person_id, invited_at, link_version)
       SELECT ?, person_id, ?, ${NEW_LINK_VERSION} FROM event_guests WHERE event_id = ?`,
    )
    .bind(eventId, now, fromEventId)
    .run();
}

/** Deja constancia de quién descargó la lista (no hay pantalla: se consulta en `audit_events`). */
export async function recordExport(
  db: D1Database,
  eventId: string,
  count: number,
  actorId: string,
  now: string,
): Promise<void> {
  await db.batch(
    auditStatements(db, 'event', eventId, actorId, now, [
      { field: 'exported', from: null, to: `${count} personas` },
    ]),
  );
}

export async function listMaterials(
  db: D1Database,
  eventId: string,
): Promise<EventMaterial[]> {
  const { results } = await db
    .prepare(
      'SELECT kind, item_id AS id FROM event_materials WHERE event_id = ? ORDER BY added_at, item_id',
    )
    .bind(eventId)
    .all<EventMaterial>();
  return results;
}

export async function addMaterial(
  db: D1Database,
  eventId: string,
  material: EventMaterial,
  reviewerId: string,
  nowIso: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT OR IGNORE INTO event_materials (event_id, kind, item_id, added_at, added_by) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(eventId, material.kind, material.id, nowIso, reviewerId)
    .run();
}

export async function removeMaterial(
  db: D1Database,
  eventId: string,
  material: { kind: string; id: string },
): Promise<void> {
  await db
    .prepare(
      'DELETE FROM event_materials WHERE event_id = ? AND kind = ? AND item_id = ?',
    )
    .bind(eventId, material.kind, material.id)
    .run();
}

/** ¿Existe y no está archivado? El nombre de la tabla sale de una lista fija, no del pedido. */
export async function materialExists(
  db: D1Database,
  { kind, id }: EventMaterial,
): Promise<boolean> {
  const table = { document: 'documents', deck: 'decks' }[kind];
  const row = await db
    .prepare(
      `SELECT 1 AS found FROM ${table} WHERE id = ? AND archived_at IS NULL`,
    )
    .bind(id)
    .first();
  return row !== null;
}
