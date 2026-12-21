import type {
  AuditChange,
  ResourceEditors,
  ResourceType,
  Reviewer,
} from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';

type Viewer = Pick<Reviewer, 'id' | 'isAdmin'>;

export type Resource = { type: ResourceType; id: string };

/** La tabla de cada tipo: todas llevan `id` y `created_by`. */
const TABLES: Record<ResourceType, string> = {
  document: 'documents',
  deck: 'decks',
  event: 'events',
};

/**
 * Condición SQL «esta persona edita ese recurso»: lo creó, es editora, o tiene `label:content` en una etiqueta
 * editora. `idExpr` es la columna con el id del recurso; usa tres `?` que se llenan con el id de la persona.
 * `type` sale del código, nunca de la petición: por eso va dentro del SQL.
 */
function editsCondition(type: ResourceType, idExpr: string): string {
  const editors = `resource_editors e WHERE e.resource_type = '${type}' AND e.resource_id = ${idExpr}`;
  return `(
    EXISTS (SELECT 1 FROM ${TABLES[type]} t WHERE t.id = ${idExpr} AND t.created_by = ?)
    OR EXISTS (SELECT 1 FROM ${editors} AND e.kind = 'person' AND e.ref_id = ?)
    OR EXISTS (
      SELECT 1 FROM resource_editors e
      JOIN label_assignments a ON a.label_id = e.ref_id AND a.person_id = ?
      JOIN label_role_permissions p ON p.role_id = a.role_id AND p.permission = 'label:content'
      WHERE e.resource_type = '${type}' AND e.resource_id = ${idExpr} AND e.kind = 'label'
    )
  )`;
}

/** ¿Puede editarlo? Un admin, siempre; el resto, por la regla de `editsCondition`. */
export async function canEdit(
  db: D1Database,
  viewer: Viewer,
  resource: Resource,
): Promise<boolean> {
  if (viewer.isAdmin) return true;
  const row = await db
    .prepare(
      `SELECT 1 AS found FROM (SELECT ? AS id) g WHERE ${editsCondition(resource.type, 'g.id')}`,
    )
    .bind(resource.id, viewer.id, viewer.id, viewer.id)
    .first();
  return row !== null;
}

/** Condición y valores para filtrar una consulta por «lo que puede editar esa persona». */
export function editableFilter(
  type: ResourceType,
  idExpr: string,
  personId: string,
): { sql: string; binds: string[] } {
  return {
    sql: editsCondition(type, idExpr),
    binds: [personId, personId, personId],
  };
}

/**
 * Lo que esa persona edita, sin el «un admin edita todo». Las presentaciones van como `deck:<id>`, que es
 * como las nombran los comentarios.
 */
export async function listOwnEditedIds(
  db: D1Database,
  personId: string,
): Promise<Set<string>> {
  const { results } = await db
    .prepare(
      `SELECT g.id FROM documents g WHERE ${editsCondition('document', 'g.id')}
       UNION SELECT 'deck:' || g.id FROM decks g WHERE ${editsCondition('deck', 'g.id')}`,
    )
    .bind(personId, personId, personId, personId, personId, personId)
    .all<{ id: string }>();
  return new Set(results.map((row) => row.id));
}

type Who = { id: string; name: string } | null;

/** Quién lo creó y cuándo, y quién lo publicó por última vez (del historial) y cuándo. */
export async function findAuthorship(
  db: D1Database,
  resource: Resource,
): Promise<{
  createdBy: Who;
  createdAt: string | null;
  updatedBy: Who;
  updatedAt: string | null;
}> {
  const created = await db
    .prepare(
      `SELECT d.created_at AS at, r.id, r.name
       FROM ${TABLES[resource.type]} d LEFT JOIN reviewers r ON r.id = d.created_by
       WHERE d.id = ?`,
    )
    .bind(resource.id)
    .first<{ at: string | null; id: string | null; name: string | null }>();
  const updated = await db
    .prepare(
      `SELECT a.at, r.id, r.name
       FROM audit_events a LEFT JOIN reviewers r ON r.id = a.actor_id
       WHERE a.entity_kind = ? AND a.entity_id = ? AND a.field = 'published'
       ORDER BY a.at DESC, a.rowid DESC LIMIT 1`,
    )
    .bind(resource.type, resource.id)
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

/** Quién lo creó (su id); null si no existe o esa persona ya no existe. */
export async function findCreatorId(
  db: D1Database,
  resource: Resource,
): Promise<string | null> {
  const row = await db
    .prepare(`SELECT created_by FROM ${TABLES[resource.type]} WHERE id = ?`)
    .bind(resource.id)
    .first<{ created_by: string | null }>();
  return row?.created_by ?? null;
}

export async function listEditors(
  db: D1Database,
  resource: Resource,
): Promise<ResourceEditors> {
  const { results } = await db
    .prepare(
      `SELECT e.kind, e.ref_id, r.name, av.updated_at AS avatar_at
       FROM resource_editors e
       LEFT JOIN reviewers r ON e.kind = 'person' AND r.id = e.ref_id
       LEFT JOIN avatars av ON av.reviewer_id = r.id
       WHERE e.resource_type = ? AND e.resource_id = ?
       ORDER BY r.name`,
    )
    .bind(resource.type, resource.id)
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

/** Deja el recurso con exactamente esos editores y deja el rastro en el historial (si algo cambió). */
export async function setEditors(
  db: D1Database,
  resource: Resource,
  personIds: string[],
  labelIds: string[],
  actorId: string,
  now: string,
): Promise<void> {
  const before = await listEditors(db, resource);
  const beforePeople = before.people.map((person) => person.id);
  const from = await describeEditors(db, beforePeople, before.labelIds);
  const to = await describeEditors(db, personIds, labelIds);
  const change: AuditChange[] =
    from === to ? [] : [{ field: 'editors', from, to }];
  const insert = (kind: 'person' | 'label', refId: string) =>
    db
      .prepare(
        'INSERT INTO resource_editors (resource_type, resource_id, kind, ref_id) VALUES (?, ?, ?, ?)',
      )
      .bind(resource.type, resource.id, kind, refId);
  await db.batch([
    db
      .prepare(
        'DELETE FROM resource_editors WHERE resource_type = ? AND resource_id = ?',
      )
      .bind(resource.type, resource.id),
    ...personIds.map((id) => insert('person', id)),
    ...labelIds.map((id) => insert('label', id)),
    ...auditStatements(db, resource.type, resource.id, actorId, now, change),
  ]);
}

/** Las etiquetas con las que nace un recurso quedan como editoras suyas (se llama junto a publicarlo; sin rastro propio: va en `labels`). */
export function bornLabelEditorStatements(
  db: D1Database,
  resource: Resource,
  labelIds: string[],
): D1PreparedStatement[] {
  return labelIds.map((id) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO resource_editors (resource_type, resource_id, kind, ref_id) VALUES (?, ?, 'label', ?)",
      )
      .bind(resource.type, resource.id, id),
  );
}
