import {
  type DocumentContent,
  type DocumentListItem,
  type DocumentVersionItem,
  documentBlocks,
  excerptOf,
  kindFromStored,
  migrateLegacyKeys,
  remapBlocks,
  type SpaceInfo,
} from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';
import { labelsByItem } from '@/shared/label.queries';

type ListRow = {
  id: string;
  title: string;
  description: string | null;
  version: string;
  updated: string;
  type: string | null;
  date: string | null;
  owner: string | null;
  attendees: string | null;
  open_threads: number | null;
  comments: number | null;
  approvals: number | null;
  comment_last: string | null;
  approval_last: string | null;
};

/** La fecha ISO más reciente de las dos (alguna puede faltar). */
function later(a: string | null, b: string | null): string | null {
  if (!a || !b) return a ?? b;
  return a > b ? a : b;
}

/** Un documento guardado, con los nombres actuales aunque se haya guardado antes de la migración 0011. */
export function readStoredDocument(json: string): DocumentContent {
  return migrateLegacyKeys(
    JSON.parse(json) as Record<string, unknown>,
  ) as unknown as DocumentContent;
}

/**
 * Documentos con la actividad de cada uno: alimenta la home. Por defecto los visibles;
 * con `archived`, los archivados (que solo ven admins y no se pueden abrir).
 */
export async function listDocuments(
  db: D1Database,
  options: { archived?: boolean } = {},
): Promise<DocumentListItem[]> {
  const { results } = await db
    .prepare(
      `SELECT d.id, d.title, d.description, d.version, d.updated,
              COALESCE(json_extract(d.content, '$.type'), json_extract(d.content, '$.tipo')) AS type,
              json_extract(d.content, '$.date') AS date,
              COALESCE(json_extract(d.content, '$.owner'), json_extract(d.content, '$.responsable')) AS owner,
              COALESCE(json_extract(d.content, '$.attendees'), json_extract(d.content, '$.participantes')) AS attendees,
              c.open_threads, c.total AS comments, a.total AS approvals,
              c.last_at AS comment_last, a.last_at AS approval_last
       FROM documents d
       LEFT JOIN (
         SELECT entity_id AS document_id,
                SUM(CASE WHEN text IS NOT NULL THEN 1 ELSE 0 END) AS total,
                SUM(CASE WHEN parent_id IS NULL AND resolved_at IS NULL AND text IS NOT NULL THEN 1 ELSE 0 END) AS open_threads,
                MAX(created_at) AS last_at
         FROM comments WHERE entity_kind = 'document' GROUP BY entity_id
       ) c ON c.document_id = d.id
       LEFT JOIN (
         SELECT document_id, COUNT(*) AS total, MAX(created_at) AS last_at
         FROM approvals GROUP BY document_id
       ) a ON a.document_id = d.id
       WHERE d.archived_at IS ${options.archived ? 'NOT NULL' : 'NULL'}
       ORDER BY d.updated DESC, d.title`,
    )
    .all<ListRow>();
  const labels = await labelsByItem(db, 'document');
  return results.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    version: row.version,
    updated: row.updated,
    type: kindFromStored(row.type),
    date: row.date,
    owner: row.owner,
    attendees: row.attendees,
    openThreads: row.open_threads ?? 0,
    comments: row.comments ?? 0,
    approvals: row.approvals ?? 0,
    lastActivityAt: later(row.comment_last, row.approval_last),
    labels: labels.get(row.id) ?? [],
  }));
}

/** ¿Existe el documento y no está archivado? */
export async function documentIsActive(
  db: D1Database,
  id: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT 1 AS found FROM documents WHERE id = ? AND archived_at IS NULL',
    )
    .bind(id)
    .first();
  return row !== null;
}

/** Si hay un documento con ese id, publicado o archivado (no se reutiliza el id de ninguno). */
export async function documentExists(
  db: D1Database,
  id: string,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS found FROM documents WHERE id = ?')
    .bind(id)
    .first();
  return row !== null;
}

/** El contenido de un documento no archivado, o null. */
export async function findDocument(
  db: D1Database,
  id: string,
): Promise<DocumentContent | null> {
  const row = await db
    .prepare(
      'SELECT content FROM documents WHERE id = ? AND archived_at IS NULL',
    )
    .bind(id)
    .first<{ content: string }>();
  return row ? readStoredDocument(row.content) : null;
}

/**
 * Los hilos de un párrafo editado pasan al bloque nuevo que más se le parece (`remapBlocks`);
 * los OK se quedan, porque aprobaban el texto anterior.
 */
async function threadMoveStatements(
  db: D1Database,
  current: DocumentContent,
  next: DocumentContent,
): Promise<D1PreparedStatement[]> {
  const { results } = await db
    .prepare(
      "SELECT DISTINCT anchor AS block_id FROM comments WHERE entity_kind = 'document' AND entity_id = ?",
    )
    .bind(next.id)
    .all<{ block_id: string }>();
  if (results.length === 0) return [];
  const after = documentBlocks(next);
  const moves = remapBlocks(
    documentBlocks(current),
    after,
    results.map((row) => row.block_id),
  );
  return [...moves].map(([from, to]) =>
    db
      .prepare(
        "UPDATE comments SET anchor = ?, excerpt = ? WHERE entity_kind = 'document' AND entity_id = ? AND anchor = ?",
      )
      .bind(to, excerptOf(after.get(to) ?? ''), next.id, from),
  );
}

/**
 * Crea el documento o lo reemplaza (y lo reactiva si estaba archivado). Lo que
 * había queda en `document_versions`. Devuelve si era nuevo.
 */
export async function saveDocument(
  db: D1Database,
  document: DocumentContent,
  reviewerId: string,
  now: string,
): Promise<{ created: boolean }> {
  const existing = await db
    .prepare('SELECT content, version FROM documents WHERE id = ?')
    .bind(document.id)
    .first<{ content: string; version: string }>();
  const content = JSON.stringify(document);
  const description = document.description ?? null;

  if (!existing) {
    await db.batch([
      db
        .prepare(
          `INSERT INTO documents (id, title, description, version, updated, content, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          document.id,
          document.title,
          description,
          document.version,
          document.updated,
          content,
          reviewerId,
          now,
          now,
        ),
      ...auditStatements(db, 'document', document.id, reviewerId, now, [
        { field: 'created', from: null, to: document.title },
      ]),
    ]);
    return { created: true };
  }

  const moves = await threadMoveStatements(
    db,
    JSON.parse(existing.content) as DocumentContent,
    document,
  );

  await db.batch([
    ...moves,
    db
      .prepare(
        'INSERT INTO document_versions (document_id, content, saved_by, saved_at) VALUES (?, ?, ?, ?)',
      )
      .bind(document.id, existing.content, reviewerId, now),
    db
      .prepare(
        `UPDATE documents
         SET title = ?, description = ?, version = ?, updated = ?, content = ?, updated_at = ?, archived_at = NULL
         WHERE id = ?`,
      )
      .bind(
        document.title,
        description,
        document.version,
        document.updated,
        content,
        now,
        document.id,
      ),
    ...auditStatements(db, 'document', document.id, reviewerId, now, [
      { field: 'published', from: existing.version, to: document.version },
    ]),
  ]);
  return { created: false };
}

/** Oculta un documento (sus comentarios se conservan). Devuelve si existía y estaba visible. */
export async function archiveDocument(
  db: D1Database,
  id: string,
  now: string,
  actorId: string,
): Promise<boolean> {
  const [result] = await db.batch([
    db
      .prepare(
        'UPDATE documents SET archived_at = ? WHERE id = ? AND archived_at IS NULL',
      )
      .bind(now, id),
    // Solo deja rastro si de verdad se archivó (el UPDATE de arriba ya corrió en el mismo lote).
    db
      .prepare(
        `INSERT INTO audit_events (id, entity_kind, entity_id, actor_id, at, field, from_value, to_value)
         SELECT ?, 'document', id, ?, ?, 'archived', NULL, NULL FROM documents WHERE id = ? AND archived_at = ?`,
      )
      .bind(crypto.randomUUID(), actorId, now, id, now),
  ]);
  return (result?.meta.changes ?? 0) > 0;
}

const DEFAULT_SPACE: SpaceInfo = { name: 'Documentos' };

export async function findSpace(db: D1Database): Promise<SpaceInfo> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = 'space'")
    .first<{ value: string }>();
  if (!row) return DEFAULT_SPACE;
  try {
    return JSON.parse(row.value) as SpaceInfo;
  } catch {
    return DEFAULT_SPACE;
  }
}

export async function saveSpace(
  db: D1Database,
  space: SpaceInfo,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO settings (key, value) VALUES ('space', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .bind(JSON.stringify(space))
    .run();
}

/**
 * Versiones de un documento, la actual primero y luego las reemplazadas (la más
 * reciente antes). Null si no existe o está archivado.
 */
export async function listDocumentVersions(
  db: D1Database,
  id: string,
): Promise<DocumentVersionItem[] | null> {
  type Row = {
    id: string | null;
    name: string | null;
    municipality: string | null;
    avatar_at: string | null;
  };
  const current = await db
    .prepare(
      `SELECT d.version, d.created_at, d.updated_at,
              r.id, r.name, r.municipality, av.updated_at AS avatar_at
       FROM documents d
       LEFT JOIN reviewers r ON r.id = d.created_by
       LEFT JOIN avatars av ON av.reviewer_id = r.id
       WHERE d.id = ? AND d.archived_at IS NULL`,
    )
    .bind(id)
    .first<Row & { version: string; created_at: string; updated_at: string }>();
  if (!current) return null;

  const { results } = await db
    .prepare(
      `SELECT json_extract(v.content, '$.version') AS version, v.saved_at,
              r.id, r.name, r.municipality, av.updated_at AS avatar_at
       FROM document_versions v
       LEFT JOIN reviewers r ON r.id = v.saved_by
       LEFT JOIN avatars av ON av.reviewer_id = r.id
       WHERE v.document_id = ?
       ORDER BY v.saved_at DESC, v.id DESC`,
    )
    .bind(id)
    .all<Row & { version: string | null; saved_at: string }>();

  const who = (row: Row) => ({
    by: row.name
      ? {
          name: row.name,
          municipality: row.municipality,
          avatarAt: row.avatar_at,
        }
      : null,
    byId: row.name ? row.id : null,
  });
  // Quien publicó la versión actual es quien reemplazó la anterior más reciente.
  const latest = results[0];
  return [
    {
      version: current.version,
      at: latest ? latest.saved_at : current.created_at,
      ...who(latest ?? current),
      current: true,
    },
    ...results.map((row) => ({
      version: row.version ?? '?',
      at: row.saved_at,
      ...who(row),
      current: false,
    })),
    // Al final, cuándo y quién creó el documento.
    {
      version: '',
      at: current.created_at,
      ...who(current),
      current: false,
      created: true,
    },
  ];
}
