import type {
  DocumentContent,
  DocumentDraft,
  DraftInfo,
  DraftListItem,
} from '@colaboradocs/review-core';
import { editableFilter } from '@/access/editors.queries';
import { readStoredDocument } from './document.queries';

type DraftRow = {
  content: string;
  revision: number;
  base_updated_at: string | null;
  updated_at: string;
  name: string | null;
  municipality: string | null;
  current_updated_at: string | null;
  label_ids: string;
};

/**
 * El documento publicado (aunque esté archivado) cambió desde que se creó el
 * borrador. Un documento que no existía al empezar y ahora sí, también.
 */
function isStale(base: string | null, current: string | null): boolean {
  return base !== current;
}

function toInfo(row: DraftRow): DraftInfo {
  return {
    revision: row.revision,
    updatedAt: row.updated_at,
    updatedBy: row.name
      ? { name: row.name, municipality: row.municipality }
      : null,
    baseUpdatedAt: row.base_updated_at,
    stale: isStale(row.base_updated_at, row.current_updated_at),
    labelIds: JSON.parse(row.label_ids) as string[],
  };
}

const SELECT_DRAFT = `
  SELECT g.content, g.revision, g.base_updated_at, g.updated_at, g.label_ids,
         r.name, r.municipality, d.updated_at AS current_updated_at
  FROM document_drafts g
  LEFT JOIN reviewers r ON r.id = g.updated_by
  LEFT JOIN documents d ON d.id = g.document_id
  WHERE g.document_id = ?`;

/** Quién empezó el borrador (su id); null si no hay borrador o esa persona ya no existe. */
export async function findDraftOwnerId(
  db: D1Database,
  documentId: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT created_by FROM document_drafts WHERE document_id = ?')
    .bind(documentId)
    .first<{ created_by: string | null }>();
  return row?.created_by ?? null;
}

/** Si hay un borrador de ese documento (de quien sea). */
export async function draftExists(
  db: D1Database,
  documentId: string,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS found FROM document_drafts WHERE document_id = ?')
    .bind(documentId)
    .first();
  return row !== null;
}

/** Los borradores, los más recientes primero; con `authorId`, solo los que empezó esa persona o los de documentos que puede editar. */
export async function listDrafts(
  db: D1Database,
  authorId?: string,
): Promise<DraftListItem[]> {
  const { results } = await db
    .prepare(
      `SELECT g.document_id AS id, json_extract(g.content, '$.title') AS title, g.updated_at,
              r.name, r.municipality, (d.id IS NULL) AS is_new
       FROM document_drafts g
       LEFT JOIN reviewers r ON r.id = g.created_by
       LEFT JOIN documents d ON d.id = g.document_id
       ${authorId ? `WHERE g.created_by = ? OR ${editableFilter('document', 'g.document_id', authorId).sql}` : ''}
       ORDER BY g.updated_at DESC`,
    )
    .bind(
      ...(authorId
        ? [
            authorId,
            ...editableFilter('document', 'g.document_id', authorId).binds,
          ]
        : []),
    )
    .all<{
      id: string;
      title: string | null;
      updated_at: string;
      name: string | null;
      municipality: string | null;
      is_new: number;
    }>();
  return results.map((row) => ({
    id: row.id,
    title: row.title ?? row.id,
    author: row.name
      ? { name: row.name, municipality: row.municipality }
      : null,
    updatedAt: row.updated_at,
    isNew: row.is_new === 1,
  }));
}

/** Quién guardó por última vez el borrador (su id); null si no hay borrador o esa persona ya no existe. */
export async function findDraftAuthorId(
  db: D1Database,
  documentId: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT updated_by FROM document_drafts WHERE document_id = ?')
    .bind(documentId)
    .first<{ updated_by: string | null }>();
  return row?.updated_by ?? null;
}

/** El borrador de un documento, o null si no hay. */
export async function findDraft(
  db: D1Database,
  documentId: string,
): Promise<DocumentDraft | null> {
  const row = await db.prepare(SELECT_DRAFT).bind(documentId).first<DraftRow>();
  if (!row) return null;
  return {
    ...toInfo(row),
    content: readStoredDocument(row.content),
  };
}

/**
 * Guarda el borrador si `expectedRevision` es la que hay (0 = no hay
 * borrador). Devuelve null si alguien guardó antes: nada se pisa.
 */
export async function saveDraft(
  db: D1Database,
  content: DocumentContent,
  expectedRevision: number,
  reviewerId: string,
  now: string,
  labelIds?: string[],
): Promise<DraftInfo | null> {
  const json = JSON.stringify(content);
  const labelsJson = labelIds ? JSON.stringify(labelIds) : null;
  let changes: number;
  if (expectedRevision === 0) {
    const result = await db
      .prepare(
        `INSERT OR IGNORE INTO document_drafts (document_id, content, revision, base_updated_at, updated_by, updated_at, created_by, label_ids)
         VALUES (?, ?, 1, (SELECT updated_at FROM documents WHERE id = ?), ?, ?, ?, COALESCE(?, '[]'))`,
      )
      .bind(
        content.id,
        json,
        content.id,
        reviewerId,
        now,
        reviewerId,
        labelsJson,
      )
      .run();
    changes = result.meta.changes ?? 0;
  } else {
    const result = await db
      .prepare(
        `UPDATE document_drafts
         SET content = ?, revision = revision + 1, updated_by = ?, updated_at = ?, label_ids = COALESCE(?, label_ids)
         WHERE document_id = ? AND revision = ?`,
      )
      .bind(json, reviewerId, now, labelsJson, content.id, expectedRevision)
      .run();
    changes = result.meta.changes ?? 0;
  }
  if (changes === 0) return null;
  const saved = await db
    .prepare(SELECT_DRAFT)
    .bind(content.id)
    .first<DraftRow>();
  return saved ? toInfo(saved) : null;
}

/** Descarta el borrador. Devuelve si había uno. */
export async function deleteDraft(
  db: D1Database,
  documentId: string,
): Promise<boolean> {
  const result = await db
    .prepare('DELETE FROM document_drafts WHERE document_id = ?')
    .bind(documentId)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

/**
 * Borra el borrador solo si sigue en esa revisión: si alguien guardó mientras
 * se publicaba, su guardado queda (y se ve como borrador viejo).
 */
export async function deleteDraftAtRevision(
  db: D1Database,
  documentId: string,
  revision: number,
): Promise<void> {
  await db
    .prepare(
      'DELETE FROM document_drafts WHERE document_id = ? AND revision = ?',
    )
    .bind(documentId, revision)
    .run();
}
