import type { ReviewComment, ThreadComment } from './review.types';

export type Thread<T extends ThreadComment = ReviewComment> = {
  root: T;
  /** Todas las respuestas del hilo, en orden cronológico (una sola capa). */
  replies: T[];
};

function byDate(a: ThreadComment, b: ThreadComment): number {
  return a.createdAt.localeCompare(b.createdAt);
}

/**
 * Los hilos de una lista de comentarios, por fecha del primero. Una respuesta a otra respuesta
 * cuelga de la raíz del hilo. Las respuestas cuyo padre no existe se descartan.
 */
export function threadsOf<T extends ThreadComment>(comments: T[]): Thread<T>[] {
  const byId = new Map(comments.map((comment) => [comment.id, comment]));
  const rootOf = (comment: T): T | null => {
    let current = comment;
    const visited = new Set<string>();
    // Sin `parentId` (una copia descargada antes de que hubiera hilos) es raíz.
    while (current.parentId) {
      if (visited.has(current.id)) return null;
      visited.add(current.id);
      const parent = byId.get(current.parentId);
      if (!parent) return null;
      current = parent;
    }
    return current;
  };

  const threads = new Map<string, Thread<T>>();
  for (const comment of [...comments].sort(byDate)) {
    if (!comment.parentId) {
      threads.set(comment.id, { root: comment, replies: [] });
      continue;
    }
    const root = rootOf(comment);
    const thread = root ? threads.get(root.id) : undefined;
    if (thread) thread.replies.push(comment);
  }
  return [...threads.values()];
}

/** Los hilos de un documento, por bloque. */
export function groupThreads(comments: ReviewComment[]): Map<string, Thread[]> {
  const byBlock = new Map<string, Thread[]>();
  for (const thread of threadsOf(comments)) {
    const list = byBlock.get(thread.root.blockId) ?? [];
    list.push(thread);
    byBlock.set(thread.root.blockId, list);
  }
  return byBlock;
}

/** Hilos sin resolver de un bloque: lo que todavía pide atención. */
export function openThreadCount(threads: Thread[]): number {
  return threads.filter((thread) => !thread.root.resolved).length;
}
