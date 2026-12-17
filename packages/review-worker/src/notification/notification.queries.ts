import {
  groupThreads,
  type NotificationChange,
  type Notifications,
  type NotificationThread,
  type ReviewComment,
  type Reviewer,
  type ReviewerLabel,
  splitMentions,
} from '@colaboradocs/review-core';
import { listOwnEditedIds } from '@/document/editors.queries';
import {
  listTaskNotifications,
  markAllTasksStatements,
} from '@/notification/task-notification.queries';

/** La marca de «todo leído» en `comment_reads`. */
const ALL_THREADS = '*';

type Person = ReviewerLabel & { id: string };

type Row = {
  seq: number;
  document_id: string;
  title: string;
  id: string;
  block_id: string;
  parent_id: string | null;
  reviewer_id: string;
  author_name: string;
  author_avatar_at: string | null;
  text: string | null;
  block_excerpt: string;
  resolved_at: string | null;
  created_at: string;
};

/** Los comentarios de documentos y presentaciones que no están archivados. */
const LIVE_COMMENTS = `
  SELECT c.rowid AS seq, c.entity_id AS document_id, COALESCE(d.title, k.title) AS title, c.id,
         c.anchor AS block_id,
         c.parent_id, c.reviewer_id, r.name AS author_name, av.updated_at AS author_avatar_at,
         c.text, c.excerpt AS block_excerpt,
         c.resolved_at, c.created_at
  FROM comments c
  JOIN reviewers r ON r.id = c.reviewer_id
  LEFT JOIN avatars av ON av.reviewer_id = r.id
  LEFT JOIN documents d ON d.id = c.entity_id AND d.archived_at IS NULL
  LEFT JOIN decks k ON 'deck:' || k.id = c.entity_id AND k.archived_at IS NULL
  WHERE c.entity_kind = 'document' AND (d.id IS NOT NULL OR k.id IS NOT NULL)
  ORDER BY c.rowid`;

function toComment(row: Row): ReviewComment {
  return {
    id: row.id,
    blockId: row.block_id,
    parentId: row.parent_id,
    authorId: row.reviewer_id,
    authorName: row.author_name,
    authorMunicipality: null,
    text: row.text,
    blockExcerpt: row.block_excerpt,
    createdAt: row.created_at,
    resolved: row.resolved_at !== null,
  };
}

async function readMarks(db: D1Database, reviewerId: string) {
  const [baseline, reads] = await Promise.all([
    db.prepare('SELECT seq FROM comment_baseline').first<{ seq: number }>(),
    db
      .prepare('SELECT thread_id, seq FROM comment_reads WHERE reviewer_id = ?')
      .bind(reviewerId)
      .all<{ thread_id: string; seq: number }>(),
  ]);
  const marks = new Map(reads.results.map((r) => [r.thread_id, r.seq]));
  const floor = Math.max(baseline?.seq ?? 0, marks.get(ALL_THREADS) ?? 0);
  return (threadId: string) => Math.max(floor, marks.get(threadId) ?? 0);
}

/** ¿Escribió en el hilo, o la mencionan en él? Los demás nombres evitan que «@Ana María» cuente para «Ana». */
function participates(
  comments: ReviewComment[],
  reviewerId: string,
  people: Person[],
): boolean {
  const me = people.find((person) => person.id === reviewerId);
  return comments.some(
    (comment) =>
      comment.authorId === reviewerId ||
      splitMentions(comment.text ?? '', people).some(
        (part) => part.kind === 'mention' && part.person === me,
      ),
  );
}

/** Las publicaciones sobre un documento que ya existía, hechas por otra persona; en orden. */
const PUBLISHED = `
  SELECT a.rowid AS seq, a.entity_id AS documentId, d.title AS documentTitle,
         a.to_value AS version, r.id AS actorId, r.name AS actorName,
         av.updated_at AS actorAvatarAt, a.at
  FROM audit_events a
  JOIN documents d ON d.id = a.entity_id AND d.archived_at IS NULL
  JOIN reviewers r ON r.id = a.actor_id
  LEFT JOIN avatars av ON av.reviewer_id = r.id
  WHERE a.entity_kind = 'document' AND a.field = 'published' AND a.actor_id != ?
  ORDER BY a.rowid`;

/** La última publicación de cada documento que le toca. */
async function listChanges(
  db: D1Database,
  reviewerId: string,
  concerns: (documentId: string) => boolean,
): Promise<NotificationChange[]> {
  const [published, baseline, reads] = await Promise.all([
    db
      .prepare(PUBLISHED)
      .bind(reviewerId)
      .all<Omit<NotificationChange, 'unread'>>(),
    db.prepare('SELECT seq FROM change_baseline').first<{ seq: number }>(),
    db
      .prepare(
        'SELECT document_id, seq FROM change_reads WHERE reviewer_id = ?',
      )
      .bind(reviewerId)
      .all<{ document_id: string; seq: number }>(),
  ]);
  const marks = new Map(reads.results.map((r) => [r.document_id, r.seq]));
  const floor = Math.max(baseline?.seq ?? 0, marks.get(ALL_THREADS) ?? 0);
  const latest = new Map(published.results.map((c) => [c.documentId, c]));
  return [...latest.values()]
    .filter((change) => concerns(change.documentId))
    .map((change) => ({
      ...change,
      unread: change.seq > Math.max(floor, marks.get(change.documentId) ?? 0),
    }));
}

/** Los hilos que le tocan: donde participa, y todos los de lo que edita. */
export async function listNotifications(
  db: D1Database,
  reviewer: Reviewer,
): Promise<Notifications> {
  const reviewerId = reviewer.id;
  const [{ results }, readUpTo, edited, people] = await Promise.all([
    db.prepare(LIVE_COMMENTS).all<Row>(),
    readMarks(db, reviewerId),
    listOwnEditedIds(db, reviewerId),
    db.prepare('SELECT id, name, municipality FROM reviewers').all<Person>(),
  ]);
  const byDocument = Map.groupBy(results, (row) => row.document_id);
  const threads: NotificationThread[] = [];
  // Comentar en un documento (o que te mencionen en él) basta para saber de sus cambios.
  const joined = new Set<string>();
  for (const [documentId, rows] of byDocument) {
    const seqOf = new Map(rows.map((row) => [row.id, row.seq]));
    const grouped = groupThreads(rows.map(toComment));
    for (const thread of [...grouped.values()].flat()) {
      const { root, replies } = thread;
      const all = [root, ...replies];
      const takesPart = participates(all, reviewerId, people.results);
      if (takesPart) joined.add(documentId);
      if (!edited.has(documentId) && !takesPart) continue;
      const alive = all.filter((c) => c.text !== null);
      const last = alive.at(-1);
      if (!last) continue;
      const mark = readUpTo(root.id);
      const unread = alive.filter(
        (c) => c.authorId !== reviewerId && (seqOf.get(c.id) ?? 0) > mark,
      ).length;
      if (unread === 0 && root.resolved) continue;
      threads.push({
        documentId,
        documentTitle: rows[0]?.title ?? documentId,
        rootId: root.id,
        blockId: root.blockId,
        blockExcerpt: root.blockExcerpt,
        lastCommentId: last.id,
        lastAuthor: last.authorName,
        lastAuthorId: last.authorId,
        lastAuthorAvatarAt:
          rows.find((row) => row.id === last.id)?.author_avatar_at ?? null,
        lastText: last.text ?? '',
        lastAt: last.createdAt,
        unread,
        resolved: root.resolved,
      });
    }
  }
  threads.sort(
    (a, b) =>
      Number(b.unread > 0) - Number(a.unread > 0) ||
      b.lastAt.localeCompare(a.lastAt),
  );
  const changes = await listChanges(
    db,
    reviewerId,
    (documentId) => edited.has(documentId) || joined.has(documentId),
  );
  const tasks = await listTaskNotifications(db, reviewer, people.results);
  return {
    unread:
      [...threads, ...tasks].reduce((total, t) => total + t.unread, 0) +
      changes.filter((change) => change.unread).length,
    changes,
    tasks,
    threads,
  };
}

const UPSERT_MARK = `
  INSERT INTO comment_reads (reviewer_id, thread_id, seq) VALUES (?, ?, ?)
  ON CONFLICT (reviewer_id, thread_id) DO UPDATE SET seq = MAX(seq, excluded.seq)`;

/**
 * Leído hasta el comentario que la persona vio, no hasta lo que haya ahora: una respuesta que
 * llegue mientras tanto sigue sin leer. Devuelve false si ese comentario no es del documento.
 */
export async function markThreadRead(
  db: D1Database,
  reviewerId: string,
  documentId: string,
  threadId: string,
  lastCommentId: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT rowid AS seq FROM comments WHERE entity_kind = 'document' AND entity_id = ? AND id = ?",
    )
    .bind(documentId, lastCommentId)
    .first<{ seq: number }>();
  if (!row) return false;
  await db.prepare(UPSERT_MARK).bind(reviewerId, threadId, row.seq).run();
  return true;
}

export async function markChangeRead(
  db: D1Database,
  reviewerId: string,
  documentId: string,
  seq: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO change_reads (reviewer_id, document_id, seq) VALUES (?, ?, ?)
       ON CONFLICT (reviewer_id, document_id) DO UPDATE SET seq = MAX(seq, excluded.seq)`,
    )
    .bind(reviewerId, documentId, seq)
    .run();
}

export async function markAllRead(
  db: D1Database,
  reviewerId: string,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO comment_reads (reviewer_id, thread_id, seq)
         SELECT ?, ?, COALESCE(MAX(rowid), 0) FROM comments WHERE true
         ON CONFLICT (reviewer_id, thread_id) DO UPDATE SET seq = excluded.seq`,
      )
      .bind(reviewerId, ALL_THREADS),
    db
      .prepare(
        `INSERT INTO change_reads (reviewer_id, document_id, seq)
         SELECT ?, ?, COALESCE(MAX(rowid), 0) FROM audit_events WHERE true
         ON CONFLICT (reviewer_id, document_id) DO UPDATE SET seq = excluded.seq`,
      )
      .bind(reviewerId, ALL_THREADS),
    ...markAllTasksStatements(db, reviewerId),
  ]);
}
