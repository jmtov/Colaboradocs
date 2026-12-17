import type { AuditEntityKind } from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';

/** Marca o reabre un hilo y lo deja en el historial (de ahí sale quién lo resolvió). */
export async function setCommentResolved(
  db: D1Database,
  kind: AuditEntityKind,
  entityId: string,
  commentId: string,
  resolved: boolean,
  actorId: string,
  nowIso: string,
): Promise<void> {
  await db.batch([
    db
      .prepare('UPDATE comments SET resolved_at = ? WHERE id = ?')
      .bind(resolved ? nowIso : null, commentId),
    ...auditStatements(db, kind, entityId, actorId, nowIso, [
      resolved
        ? { field: 'comment_resolved', from: null, to: commentId }
        : { field: 'comment_reopened', from: commentId, to: null },
    ]),
  ]);
}
