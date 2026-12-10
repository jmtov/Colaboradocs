import type { AuditChange, AuditEntityKind } from '@colaboradocs/review-core';

/** Una fila del historial por cada cambio, para ir en el mismo lote que el cambio (nunca aparte: o entran los dos o ninguno). */
export function auditStatements(
  db: D1Database,
  kind: AuditEntityKind,
  entityId: string,
  actorId: string,
  nowIso: string,
  changes: AuditChange[],
): D1PreparedStatement[] {
  return changes.map((change) =>
    db
      .prepare(
        `INSERT INTO audit_events (id, entity_kind, entity_id, actor_id, at, field, from_value, to_value)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        kind,
        entityId,
        actorId,
        nowIso,
        change.field,
        change.from,
        change.to,
      ),
  );
}
