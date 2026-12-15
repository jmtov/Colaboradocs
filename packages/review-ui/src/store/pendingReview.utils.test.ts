import type { ReviewSnapshot } from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import type { SyncEntry, SyncOp } from './createSyncStore';
import { applyPendingToReview } from './pendingReview.utils';

const me = {
  id: 'ana',
  name: 'Ana',
  isAdmin: false,
  isAgent: false,
  municipality: 'Cali',
};

function snapshot(overrides: Partial<ReviewSnapshot> = {}): ReviewSnapshot {
  return { me, comments: [], approvals: [], reviewers: {}, ...overrides };
}

let seq = 0;
function entry(payload: SyncOp, id = `e${++seq}`): SyncEntry {
  return {
    id,
    seq,
    scope: 'ana',
    kind: payload.kind,
    payload,
    status: 'pending',
    createdAt: Date.parse('2026-12-12T10:00:00.000Z'),
    updatedAt: 0,
  } as SyncEntry;
}

const comment = (documentId = 'doc'): SyncOp => ({
  kind: 'block.comment',
  documentId,
  comment: {
    blockId: 'b-1',
    parentId: null,
    text: 'Ojo',
    blockExcerpt: 'Hola',
  },
});
const approval = (approved: boolean, documentId = 'doc'): SyncOp => ({
  kind: 'block.approval',
  documentId,
  blockId: 'b-1',
  approved,
});

describe('applyPendingToReview', () => {
  it('sin nada de ese documento en la cola, devuelve el mismo snapshot', () => {
    const base = snapshot();
    expect(applyPendingToReview(base, 'doc', [])).toBe(base);
    expect(applyPendingToReview(base, 'doc', [entry(comment('otro'))])).toBe(
      base,
    );
    expect(
      applyPendingToReview(base, 'doc', [
        entry({ kind: 'task.comment', taskId: 't', text: 'x' }),
      ]),
    ).toBe(base);
  });

  it('sin snapshot o sin documento abierto, no hace nada', () => {
    expect(applyPendingToReview(null, 'doc', [entry(comment())])).toBeNull();
    const base = snapshot();
    expect(applyPendingToReview(base, null, [entry(comment())])).toBe(base);
  });

  it('un comentario pendiente se ve como de quien entró, con el id de su entrada', () => {
    const result = applyPendingToReview(snapshot(), 'doc', [
      entry(comment(), 'clave-1'),
    ]);
    expect(result?.comments).toEqual([
      {
        id: 'clave-1',
        blockId: 'b-1',
        parentId: null,
        authorId: 'ana',
        authorName: 'Ana',
        authorMunicipality: 'Cali',
        text: 'Ojo',
        blockExcerpt: 'Hola',
        createdAt: '2026-12-12T10:00:00.000Z',
        resolved: false,
      },
    ]);
    expect(result?.reviewers.ana).toEqual({
      name: 'Ana',
      municipality: 'Cali',
    });
  });

  it('los comentarios pendientes van después de los del servidor, en orden', () => {
    const server = {
      id: 'c0',
      blockId: 'b-1',
      parentId: null,
      authorId: 'luis',
      authorName: 'Luis',
      authorMunicipality: null,
      text: 'Antes',
      blockExcerpt: '',
      createdAt: '2026-12-01T00:00:00.000Z',
      resolved: false,
    };
    const result = applyPendingToReview(
      snapshot({ comments: [server] }),
      'doc',
      [entry(comment(), 'a'), entry(comment(), 'b')],
    );
    expect(result?.comments.map((item) => item.id)).toEqual(['c0', 'a', 'b']);
  });

  it('un OK pendiente se suma; quitar el propio lo saca; no toca el de otra persona', () => {
    const luis = {
      blockId: 'b-1',
      reviewerId: 'luis',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const mine = {
      blockId: 'b-1',
      reviewerId: 'ana',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const added = applyPendingToReview(snapshot({ approvals: [luis] }), 'doc', [
      entry(approval(true)),
    ]);
    expect(added?.approvals.map((a) => a.reviewerId)).toEqual(['luis', 'ana']);
    const removed = applyPendingToReview(
      snapshot({ approvals: [luis, mine] }),
      'doc',
      [entry(approval(false))],
    );
    expect(removed?.approvals).toEqual([luis]);
  });

  it('poner y quitar el OK dejan el último; no se duplica', () => {
    const result = applyPendingToReview(snapshot(), 'doc', [
      entry(approval(true)),
      entry(approval(false)),
      entry(approval(true)),
    ]);
    expect(result?.approvals).toHaveLength(1);
    const twice = applyPendingToReview(snapshot(), 'doc', [
      entry(approval(true)),
      entry(approval(true)),
    ]);
    expect(twice?.approvals).toHaveLength(1);
  });

  it('no modifica el snapshot original', () => {
    const base = snapshot();
    applyPendingToReview(base, 'doc', [
      entry(comment()),
      entry(approval(true)),
    ]);
    expect(base.comments).toEqual([]);
    expect(base.approvals).toEqual([]);
  });
});
