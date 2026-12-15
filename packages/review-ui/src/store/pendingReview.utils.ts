import type { ReviewSnapshot } from '@colaboradocs/review-core';
import type { SyncEntry } from './createSyncStore';

/**
 * El documento tal como quedaría con lo que espera en la cola: los comentarios y los OK que se hicieron
 * sin red ya puestos. Un comentario pendiente lleva por id el de su entrada en la cola (así se reconoce
 * como pendiente). Sin nada de ese documento en la cola, devuelve el mismo snapshot.
 */
export function applyPendingToReview(
  snapshot: ReviewSnapshot | null,
  documentId: string | null,
  waiting: SyncEntry[],
): ReviewSnapshot | null {
  if (!snapshot || documentId === null) return snapshot;
  const mine = waiting.filter(
    (entry) =>
      (entry.payload.kind === 'block.comment' ||
        entry.payload.kind === 'block.approval') &&
      entry.payload.documentId === documentId,
  );
  if (mine.length === 0) return snapshot;

  const { me } = snapshot;
  let comments = snapshot.comments;
  let approvals = snapshot.approvals;
  for (const entry of mine) {
    const op = entry.payload;
    if (op.kind === 'block.comment') {
      comments = [
        ...comments,
        {
          id: entry.id,
          blockId: op.comment.blockId,
          parentId: op.comment.parentId,
          authorId: me.id,
          authorName: me.name,
          authorMunicipality: me.municipality,
          text: op.comment.text,
          blockExcerpt: op.comment.blockExcerpt,
          createdAt: new Date(entry.createdAt).toISOString(),
          resolved: false,
        },
      ];
    } else if (op.kind === 'block.approval') {
      const others = approvals.filter(
        (approval) =>
          !(approval.blockId === op.blockId && approval.reviewerId === me.id),
      );
      approvals = op.approved
        ? [
            ...others,
            {
              blockId: op.blockId,
              reviewerId: me.id,
              createdAt: new Date(entry.createdAt).toISOString(),
            },
          ]
        : others;
    }
  }
  return {
    ...snapshot,
    comments,
    approvals,
    reviewers: {
      ...snapshot.reviewers,
      [me.id]: { name: me.name, municipality: me.municipality },
    },
  };
}
