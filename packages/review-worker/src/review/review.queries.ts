import type {
  BlockApproval,
  CommentFeed,
  NewComment,
  ReviewComment,
} from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';

type CommentRow = {
  id: string;
  block_id: string;
  parent_id: string | null;
  reviewer_id: string;
  author_name: string;
  author_municipality: string | null;
  text: string | null;
  block_excerpt: string;
  resolved_at: string | null;
  resolved_by_name: string | null;
  created_at: string;
  edited_at: string | null;
};

const COMMENT_SELECT = `
  SELECT c.id, c.anchor AS block_id, c.parent_id, c.reviewer_id, r.name AS author_name, r.municipality AS author_municipality,
         c.text, c.excerpt AS block_excerpt, c.resolved_at, c.created_at, c.edited_at,
         (SELECT rb.name FROM audit_events a JOIN reviewers rb ON rb.id = a.actor_id
           WHERE a.entity_kind = 'document' AND a.entity_id = c.entity_id
             AND a.field = 'comment_resolved' AND a.to_value = c.id
           ORDER BY a.rowid DESC LIMIT 1) AS resolved_by_name
  FROM comments c
  JOIN reviewers r ON r.id = c.reviewer_id`;

function toComment(row: CommentRow): ReviewComment {
  return {
    id: row.id,
    blockId: row.block_id,
    parentId: row.parent_id,
    authorId: row.reviewer_id,
    authorName: row.author_name,
    authorMunicipality: row.author_municipality,
    text: row.text,
    blockExcerpt: row.block_excerpt,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    resolved: row.resolved_at !== null,
    resolvedAt: row.resolved_at,
    resolvedByName: row.resolved_by_name,
  };
}

export async function listComments(
  db: D1Database,
  documentId: string,
): Promise<ReviewComment[]> {
  const { results } = await db
    .prepare(
      `${COMMENT_SELECT} WHERE c.entity_kind = 'document' AND c.entity_id = ? ORDER BY c.created_at`,
    )
    .bind(documentId)
    .all<CommentRow>();
  return results.map(toComment);
}

export async function findComment(
  db: D1Database,
  documentId: string,
  commentId: string,
): Promise<ReviewComment | null> {
  const row = await db
    .prepare(
      `${COMMENT_SELECT} WHERE c.entity_kind = 'document' AND c.entity_id = ? AND c.id = ?`,
    )
    .bind(documentId, commentId)
    .first<CommentRow>();
  return row ? toComment(row) : null;
}

export async function insertComment(
  db: D1Database,
  documentId: string,
  reviewerId: string,
  comment: NewComment,
  id: string,
  now: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO comments
         (id, entity_kind, entity_id, anchor, parent_id, reviewer_id, text, excerpt, created_at)
       VALUES (?, 'document', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      documentId,
      comment.blockId,
      comment.parentId,
      reviewerId,
      comment.text,
      comment.blockExcerpt,
      now,
    )
    .run();
}

/** Borrado suave: el hilo conserva su forma y el texto queda en null. */
export async function clearCommentText(
  db: D1Database,
  commentId: string,
): Promise<void> {
  await db
    .prepare('UPDATE comments SET text = NULL WHERE id = ?')
    .bind(commentId)
    .run();
}

export async function updateCommentText(
  db: D1Database,
  commentId: string,
  text: string,
  nowIso: string,
): Promise<void> {
  await db
    .prepare('UPDATE comments SET text = ?, edited_at = ? WHERE id = ?')
    .bind(text, nowIso, commentId)
    .run();
}

/** Marca o reabre un hilo y lo deja en el historial (de ahí sale quién lo resolvió). */
export async function setCommentResolved(
  db: D1Database,
  documentId: string,
  commentId: string,
  resolved: boolean,
  actorId: string,
  nowIso: string,
): Promise<void> {
  await db.batch([
    db
      .prepare('UPDATE comments SET resolved_at = ? WHERE id = ?')
      .bind(resolved ? nowIso : null, commentId),
    ...auditStatements(db, 'document', documentId, actorId, nowIso, [
      resolved
        ? { field: 'comment_resolved', from: null, to: commentId }
        : { field: 'comment_reopened', from: commentId, to: null },
    ]),
  ]);
}

export async function listApprovals(
  db: D1Database,
  documentId: string,
): Promise<BlockApproval[]> {
  const { results } = await db
    .prepare(
      'SELECT block_id, reviewer_id, created_at FROM approvals WHERE document_id = ?',
    )
    .bind(documentId)
    .all<{ block_id: string; reviewer_id: string; created_at: string }>();
  return results.map((row) => ({
    blockId: row.block_id,
    reviewerId: row.reviewer_id,
    createdAt: row.created_at,
  }));
}

export async function addApproval(
  db: D1Database,
  documentId: string,
  blockId: string,
  reviewerId: string,
  now: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT OR IGNORE INTO approvals (document_id, block_id, reviewer_id, created_at) VALUES (?, ?, ?, ?)',
    )
    .bind(documentId, blockId, reviewerId, now)
    .run();
}

export async function removeApproval(
  db: D1Database,
  documentId: string,
  blockId: string,
  reviewerId: string,
): Promise<void> {
  await db
    .prepare(
      'DELETE FROM approvals WHERE document_id = ? AND block_id = ? AND reviewer_id = ?',
    )
    .bind(documentId, blockId, reviewerId)
    .run();
}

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
// El `+` de `+c.entity_kind` deja que recorra por rowid en vez de usar el índice por entidad.
export async function listCommentsSince(
  db: D1Database,
  since: number,
): Promise<CommentFeed> {
  const { results } = await db
    .prepare(
      `${COMMENT_SELECT.replace('SELECT c.id', 'SELECT c.rowid AS seq, c.entity_id AS document_id, c.id')}
       WHERE +c.entity_kind = 'document' AND c.rowid > ? ORDER BY c.rowid LIMIT ?`,
    )
    .bind(since, FEED_LIMIT)
    .all<CommentRow & { seq: number; document_id: string }>();
  return {
    cursor: results.at(-1)?.seq ?? since,
    comments: results.map((row) => ({
      ...toComment(row),
      documentId: row.document_id,
    })),
  };
}
