import { eventSlug } from '@colaboradocs/review-core';

export async function isSlugTaken(
  db: D1Database,
  slug: string,
  eventId: string,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS found FROM events WHERE slug = ? AND id != ?')
    .bind(slug, eventId)
    .first();
  return row !== null;
}

/** Una dirección libre a partir del nombre: si ya está, con la fecha; si aún, numerada. */
export async function freeSlug(
  db: D1Database,
  name: string,
  date: string,
  eventId: string,
): Promise<string> {
  const base = eventSlug(name) || 'evento';
  let candidate = base;
  for (let n = 2; await isSlugTaken(db, candidate, eventId); n++) {
    candidate = n === 2 ? `${base}-${date}` : `${base}-${date}-${n - 1}`;
  }
  return candidate;
}

/** Le pone dirección al evento que aún no tiene. */
export async function ensureSlug(db: D1Database, eventId: string) {
  const event = await db
    .prepare('SELECT name, date, slug FROM events WHERE id = ?')
    .bind(eventId)
    .first<{ name: string; date: string; slug: string | null }>();
  if (!event || event.slug) return;
  await db
    .prepare('UPDATE events SET slug = ? WHERE id = ?')
    .bind(await freeSlug(db, event.name, event.date, eventId), eventId)
    .run();
}
