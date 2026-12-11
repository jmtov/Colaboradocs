import type { Pin, PinKind } from '@colaboradocs/review-core';

/** La tabla donde vive cada tipo de cosa fijable. */
const TABLE_BY_KIND: Record<PinKind, string> = {
  document: 'documents',
  deck: 'decks',
  label: 'labels',
};

/** Los fijados de una persona, el más reciente primero. */
export async function listPins(
  db: D1Database,
  reviewerId: string,
): Promise<Pin[]> {
  const { results } = await db
    .prepare(
      'SELECT kind, item_id FROM pins WHERE reviewer_id = ? ORDER BY pinned_at DESC, item_id',
    )
    .bind(reviewerId)
    .all<{ kind: PinKind; item_id: string }>();
  return results.map((row) => ({ kind: row.kind, id: row.item_id }));
}

export async function countPins(
  db: D1Database,
  reviewerId: string,
): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS total FROM pins WHERE reviewer_id = ?')
    .bind(reviewerId)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

export async function isPinned(
  db: D1Database,
  reviewerId: string,
  pin: Pin,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT 1 AS found FROM pins WHERE reviewer_id = ? AND kind = ? AND item_id = ?',
    )
    .bind(reviewerId, pin.kind, pin.id)
    .first();
  return row !== null;
}

/** ¿Existe lo que se quiere fijar? (El nombre de la tabla sale de una lista fija, no del pedido.) */
export async function pinTargetExists(
  db: D1Database,
  pin: Pin,
): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS found FROM ${TABLE_BY_KIND[pin.kind]} WHERE id = ?`)
    .bind(pin.id)
    .first();
  return row !== null;
}

export async function insertPin(
  db: D1Database,
  reviewerId: string,
  pin: Pin,
  nowIso: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT OR IGNORE INTO pins (reviewer_id, kind, item_id, pinned_at) VALUES (?, ?, ?, ?)',
    )
    .bind(reviewerId, pin.kind, pin.id, nowIso)
    .run();
}

export async function deletePin(
  db: D1Database,
  reviewerId: string,
  pin: Pin,
): Promise<void> {
  await db
    .prepare(
      'DELETE FROM pins WHERE reviewer_id = ? AND kind = ? AND item_id = ?',
    )
    .bind(reviewerId, pin.kind, pin.id)
    .run();
}
