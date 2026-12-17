import {
  type CommentEntity,
  type CommentEntityKind,
  canSeeTask,
  type Reviewer,
} from '@colaboradocs/review-core';
import { findTask } from '@/task/task.queries';

/**
 * Lo único que cambia de una cosa comentable a otra: cómo se llama, dónde está, quién la ve
 * y a quién se avisa. Todo lo demás de un comentario es igual.
 */
type CommentableKind = {
  /** null si no existe, está archivada o esa persona no la ve. */
  describe: (
    db: D1Database,
    id: string,
    viewer: Reviewer,
  ) => Promise<{ title: string; path: string } | null>;
  liveEvent: (id: string) => { type: 'comments' | 'tasks'; documentId: string };
};

const DECK_PREFIX = 'deck:';

export const COMMENTABLE: Record<CommentEntityKind, CommentableKind> = {
  // Las presentaciones comentan como documentos, con id `deck:<id>`.
  document: {
    describe: async (db, id) => {
      const deck = id.startsWith(DECK_PREFIX)
        ? id.slice(DECK_PREFIX.length)
        : null;
      const row = await db
        .prepare(
          `SELECT title FROM ${deck === null ? 'documents' : 'decks'} WHERE id = ? AND archived_at IS NULL`,
        )
        .bind(deck ?? id)
        .first<{ title: string }>();
      if (!row) return null;
      const path =
        deck === null
          ? `/d/${encodeURIComponent(id)}`
          : `/p/${encodeURIComponent(deck)}`;
      return { title: row.title, path };
    },
    liveEvent: (id) => ({ type: 'comments', documentId: id }),
  },
  task: {
    describe: async (db, id, viewer) => {
      const task = await findTask(db, id);
      if (!task || !canSeeTask(viewer, task)) return null;
      return { title: task.title, path: '/tareas' };
    },
    liveEvent: () => ({ type: 'tasks', documentId: '' }),
  },
};

export async function describeEntity(
  db: D1Database,
  kind: CommentEntityKind,
  id: string,
  viewer: Reviewer,
): Promise<CommentEntity | null> {
  const found = await COMMENTABLE[kind].describe(db, id, viewer);
  return found && { kind, id, ...found };
}
