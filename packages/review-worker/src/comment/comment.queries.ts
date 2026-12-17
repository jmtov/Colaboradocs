import type { CommentEntityKind, FeedComment } from '@colaboradocs/review-core';

export type StoredComment = FeedComment & {
  seq: number;
  entityKind: CommentEntityKind;
  entityId: string;
  anchor: string | null;
};

const SELECT = `
  SELECT c.rowid AS seq, c.id, c.parent_id AS parentId, c.entity_kind AS entityKind,
         c.entity_id AS entityId, c.anchor, c.excerpt, c.text, r.name AS authorName
  FROM comments c
  JOIN reviewers r ON r.id = c.reviewer_id`;

/** Cuántos comentarios trae como máximo una consulta de novedades. */
const FEED_LIMIT = 100;

export async function latestCommentCursor(db: D1Database): Promise<number> {
  const row = await db
    .prepare('SELECT COALESCE(MAX(rowid), 0) AS cursor FROM comments')
    .first<{ cursor: number }>();
  return row?.cursor ?? 0;
}

/**
 * El cursor es el `rowid`: D1 escribe de a uno, así que sigue el orden de guardado (la fecha no
 * lo garantiza) y mudar un hilo de bloque no lo cambia. Un comentario nunca se borra de la tabla.
 */
export async function listCommentsSince(
  db: D1Database,
  since: number,
): Promise<StoredComment[]> {
  const { results } = await db
    .prepare(`${SELECT} WHERE c.rowid > ? ORDER BY c.rowid LIMIT ?`)
    .bind(since, FEED_LIMIT)
    .all<StoredComment>();
  return results;
}

/** El hilo en el que está un comentario, la raíz primero; vacío si no existe. */
export async function listThread(
  db: D1Database,
  commentId: string,
): Promise<StoredComment[]> {
  const { results } = await db
    .prepare(
      `WITH RECURSIVE up(id, parent_id) AS (
         SELECT id, parent_id FROM comments WHERE id = ?
         UNION SELECT c.id, c.parent_id FROM comments c JOIN up ON c.id = up.parent_id
       ),
       thread(id) AS (
         SELECT id FROM up WHERE parent_id IS NULL
         UNION SELECT c.id FROM comments c JOIN thread ON c.parent_id = thread.id
       )
       ${SELECT} WHERE c.id IN (SELECT id FROM thread)
       ORDER BY c.parent_id IS NOT NULL, c.created_at, c.rowid`,
    )
    .bind(commentId)
    .all<StoredComment>();
  return results;
}

/** Una respuesta cuelga de la raíz y hereda de ella de qué es y qué parte. */
export async function insertReply(
  db: D1Database,
  root: StoredComment,
  reply: { id: string; authorId: string; text: string },
  nowIso: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO comments
         (id, entity_kind, entity_id, anchor, excerpt, parent_id, reviewer_id, text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      reply.id,
      root.entityKind,
      root.entityId,
      root.anchor,
      root.excerpt,
      root.id,
      reply.authorId,
      reply.text,
      nowIso,
    )
    .run();
}
