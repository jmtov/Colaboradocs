import type {
  AuditChange,
  DocumentEditors,
  Reviewer,
} from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';

type Viewer = Pick<Reviewer, 'id' | 'isAdmin'>;

/**
 * Condición SQL «esta persona edita ese documento»: lo creó, es editora, o tiene `label:content` en una etiqueta
 * editora. `documentExpr` es la columna con el id del documento; usa tres `?` que se llenan con el id de la persona (y nada más: el documento va en la expresión).
 */
function editsCondition(documentExpr: string): string {
  return `(
    EXISTS (SELECT 1 FROM documents d WHERE d.id = ${documentExpr} AND d.created_by = ?)
    OR EXISTS (SELECT 1 FROM document_editors e WHERE e.document_id = ${documentExpr} AND e.kind = 'person' AND e.ref_id = ?)
    OR EXISTS (
      SELECT 1 FROM document_editors e
      JOIN label_assignments a ON a.label_id = e.ref_id AND a.person_id = ?
      JOIN label_role_permissions p ON p.role_id = a.role_id AND p.permission = 'label:content'
      WHERE e.document_id = ${documentExpr} AND e.kind = 'label'
    )
  )`;
}

/** ¿Puede editar ese documento? Un admin, siempre; el resto, por la regla de `editsCondition`. */
export async function canEditDocument(
  db: D1Database,
  viewer: Viewer,
  documentId: string,
): Promise<boolean> {
  if (viewer.isAdmin) return true;
  const row = await db
    .prepare(
      `SELECT 1 AS found FROM (SELECT ? AS document_id) g WHERE ${editsCondition('g.document_id')}`,
    )
    .bind(documentId, viewer.id, viewer.id, viewer.id)
    .first();
  return row !== null;
}

/** Condición y valores para filtrar borradores por «los que puede editar esa persona». */
export function editableDraftFilter(personId: string): {
  sql: string;
  binds: string[];
} {
  return {
    sql: editsCondition('g.document_id'),
    binds: [personId, personId, personId],
  };
}

/**
 * Lo que esa persona edita, sin el «un admin edita todo»: documentos (creados o donde es editora)
 * y presentaciones que creó (`deck:<id>`).
 */
export async function listOwnEditedIds(
  db: D1Database,
  personId: string,
): Promise<Set<string>> {
  const { results } = await db
    .prepare(
      `SELECT g.id FROM documents g WHERE ${editsCondition('g.id')}
       UNION SELECT 'deck:' || k.id FROM decks k WHERE k.created_by = ?`,
    )
    .bind(personId, personId, personId, personId)
    .all<{ id: string }>();
  return new Set(results.map((row) => row.id));
}

type Who = { id: string; name: string } | null;

/** Quién creó el documento y cuándo, y quién lo publicó por última vez (del historial) y cuándo. */
export async function findAuthorship(
  db: D1Database,
  documentId: string,
): Promise<{
  createdBy: Who;
  createdAt: string | null;
  updatedBy: Who;
  updatedAt: string | null;
}> {
  const created = await db
    .prepare(
      `SELECT d.created_at AS at, r.id, r.name
       FROM documents d LEFT JOIN reviewers r ON r.id = d.created_by
       WHERE d.id = ?`,
    )
    .bind(documentId)
    .first<{ at: string | null; id: string | null; name: string | null }>();
  const updated = await db
    .prepare(
      `SELECT a.at, r.id, r.name
       FROM audit_events a LEFT JOIN reviewers r ON r.id = a.actor_id
       WHERE a.entity_kind = 'document' AND a.entity_id = ? AND a.field = 'published'
       ORDER BY a.at DESC, a.rowid DESC LIMIT 1`,
    )
    .bind(documentId)
    .first<{ at: string; id: string | null; name: string | null }>();
  const who = (row: { id: string | null; name: string | null } | null): Who =>
    row?.id && row.name ? { id: row.id, name: row.name } : null;
  return {
    createdBy: who(created),
    createdAt: created?.at ?? null,
    updatedBy: who(updated),
    updatedAt: updated?.at ?? null,
  };
}

/** Quién creó el documento (su id); null si no existe o esa persona ya no existe. */
export async function findCreatorId(
  db: D1Database,
  documentId: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT created_by FROM documents WHERE id = ?')
    .bind(documentId)
    .first<{ created_by: string | null }>();
  return row?.created_by ?? null;
}

export async function listEditors(
  db: D1Database,
  documentId: string,
): Promise<DocumentEditors> {
  const { results } = await db
    .prepare(
      `SELECT e.kind, e.ref_id, r.name, av.updated_at AS avatar_at
       FROM document_editors e
       LEFT JOIN reviewers r ON e.kind = 'person' AND r.id = e.ref_id
       LEFT JOIN avatars av ON av.reviewer_id = r.id
       WHERE e.document_id = ?
       ORDER BY r.name`,
    )
    .bind(documentId)
    .all<{
      kind: 'person' | 'label';
      ref_id: string;
      name: string | null;
      avatar_at: string | null;
    }>();
  return {
    people: results
      .filter((row) => row.kind === 'person' && row.name !== null)
      .map((row) => ({
        id: row.ref_id,
        name: row.name as string,
        avatarAt: row.avatar_at,
      })),
    labelIds: results
      .filter((row) => row.kind === 'label')
      .map((row) => row.ref_id),
  };
}

async function names(
  db: D1Database,
  table: 'reviewers' | 'labels',
  ids: string[],
): Promise<string> {
  if (ids.length === 0) return '';
  const { results } = await db
    .prepare(
      `SELECT name FROM ${table} WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY name`,
    )
    .bind(...ids)
    .all<{ name: string }>();
  return results.map((row) => row.name).join(', ');
}

/** El texto del historial: «Personas: Ana, Luis · Etiquetas: Eje»; null si no hay nadie. */
async function describeEditors(
  db: D1Database,
  personIds: string[],
  labelIds: string[],
): Promise<string | null> {
  const parts = [
    personIds.length > 0
      ? `Personas: ${await names(db, 'reviewers', personIds)}`
      : null,
    labelIds.length > 0
      ? `Etiquetas: ${await names(db, 'labels', labelIds)}`
      : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Deja a ese documento con exactamente esos editores y deja el rastro en el historial (si algo cambió). */
export async function setEditors(
  db: D1Database,
  documentId: string,
  personIds: string[],
  labelIds: string[],
  actorId: string,
  now: string,
): Promise<void> {
  const before = await listEditors(db, documentId);
  const beforePeople = before.people.map((person) => person.id);
  const from = await describeEditors(db, beforePeople, before.labelIds);
  const to = await describeEditors(db, personIds, labelIds);
  const change: AuditChange[] =
    from === to ? [] : [{ field: 'editors', from, to }];
  await db.batch([
    db
      .prepare('DELETE FROM document_editors WHERE document_id = ?')
      .bind(documentId),
    ...personIds.map((id) =>
      db
        .prepare(
          "INSERT INTO document_editors (document_id, kind, ref_id) VALUES (?, 'person', ?)",
        )
        .bind(documentId, id),
    ),
    ...labelIds.map((id) =>
      db
        .prepare(
          "INSERT INTO document_editors (document_id, kind, ref_id) VALUES (?, 'label', ?)",
        )
        .bind(documentId, id),
    ),
    ...auditStatements(db, 'document', documentId, actorId, now, change),
  ]);
}

/** Las etiquetas con las que nace un documento quedan como editoras suyas (se llama junto a publicarlo; sin rastro propio: va en `labels`). */
export function bornLabelEditorStatements(
  db: D1Database,
  documentId: string,
  labelIds: string[],
): D1PreparedStatement[] {
  return labelIds.map((id) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO document_editors (document_id, kind, ref_id) VALUES (?, 'label', ?)",
      )
      .bind(documentId, id),
  );
}
