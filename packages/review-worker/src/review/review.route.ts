import {
  EXCERPT_LENGTH,
  MAX_COMMENT_LENGTH,
  type NewComment,
  type ReviewSnapshot,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { listReviewerLabels } from '@/access/reviewers.queries';
import {
  addApproval,
  clearCommentText,
  findComment,
  insertComment,
  latestCommentCursor,
  listApprovals,
  listComments,
  listCommentsSince,
  removeApproval,
  setCommentResolved,
  updateCommentText,
} from '@/review/review.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { idempotent } from '@/shared/idempotency.middleware';
import { emitLive } from '@/shared/live.utils';

const BLOCK_ID_PATTERN = /^[a-z0-9-]{1,100}$/;

/**
 * Comentarios y OK de un documento (la sesión y el id del documento los exige `index.ts`) y las
 * novedades de todos, que piden sesión aquí.
 */
export const reviewRoute = new Hono<AppEnv>()
  // Sin `since` no se repasa la historia: devuelve solo el cursor de donde empezar.
  .get('/comments', requireReviewer, async (c) => {
    const since = c.req.query('since');
    if (since === undefined) {
      const cursor = await latestCommentCursor(c.env.DB);
      return c.json({ cursor, comments: [] });
    }
    if (!/^\d{1,15}$/.test(since)) return errorResponse(c, 'invalid_request');
    return c.json(await listCommentsSince(c.env.DB, Number(since)));
  })

  .get('/documents/:documentId/review', async (c) => {
    const documentId = c.req.param('documentId');
    const snapshot: ReviewSnapshot = {
      me: c.get('reviewer'),
      comments: await listComments(c.env.DB, documentId),
      approvals: await listApprovals(c.env.DB, documentId),
      reviewers: await listReviewerLabels(c.env.DB),
    };
    return c.json(snapshot);
  })

  .post('/documents/:documentId/comments', idempotent, async (c) => {
    const documentId = c.req.param('documentId');
    const body = await readJsonObject(c);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const blockId = body?.blockId;
    const parentId = body?.parentId ?? null;
    const excerpt =
      typeof body?.blockExcerpt === 'string' ? body.blockExcerpt : '';
    if (
      !text ||
      text.length > MAX_COMMENT_LENGTH ||
      typeof blockId !== 'string' ||
      !BLOCK_ID_PATTERN.test(blockId) ||
      (parentId !== null && typeof parentId !== 'string')
    ) {
      return errorResponse(c, 'invalid_request');
    }

    if (parentId !== null) {
      const parent = await findComment(c.env.DB, documentId, parentId);
      // El motivo se ve en la bandeja de lo que no se pudo enviar (una respuesta escrita sin conexión).
      if (!parent) {
        return errorResponse(c, 'invalid_request', [
          'El comentario al que respondes ya no existe.',
        ]);
      }
      if (parent.blockId !== blockId) {
        return errorResponse(c, 'invalid_request', [
          'El comentario al que respondes es de otro bloque.',
        ]);
      }
    }

    const comment: NewComment = {
      blockId,
      parentId,
      text,
      blockExcerpt: excerpt.slice(0, EXCERPT_LENGTH),
    };
    const id = crypto.randomUUID();
    await insertComment(
      c.env.DB,
      documentId,
      c.get('reviewer').id,
      comment,
      id,
      new Date().toISOString(),
    );
    emitLive(c, { type: 'comments', documentId });
    const created = await findComment(c.env.DB, documentId, id);
    return c.json(created, 201);
  })

  // Editar es solo de quien lo escribió (un admin puede borrarlo, no reescribirlo).
  .patch('/documents/:documentId/comments/:commentId', async (c) => {
    const documentId = c.req.param('documentId');
    const comment = await findComment(
      c.env.DB,
      documentId,
      c.req.param('commentId'),
    );
    if (!comment || comment.text === null) {
      return errorResponse(c, 'not_found');
    }
    if (comment.authorId !== c.get('reviewer').id) {
      return errorResponse(c, 'forbidden');
    }
    const body = await readJsonObject(c);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > MAX_COMMENT_LENGTH) {
      return errorResponse(c, 'invalid_request');
    }
    await updateCommentText(
      c.env.DB,
      comment.id,
      text,
      new Date().toISOString(),
    );
    emitLive(c, { type: 'comments', documentId });
    return c.body(null, 204);
  })

  .delete('/documents/:documentId/comments/:commentId', async (c) => {
    const comment = await findComment(
      c.env.DB,
      c.req.param('documentId'),
      c.req.param('commentId'),
    );
    if (!comment) return errorResponse(c, 'not_found');
    const reviewer = c.get('reviewer');
    if (comment.authorId !== reviewer.id && !reviewer.isAdmin) {
      return errorResponse(c, 'forbidden');
    }
    await clearCommentText(c.env.DB, comment.id);
    emitLive(c, {
      type: 'comments',
      documentId: c.req.param('documentId'),
    });
    return c.body(null, 204);
  })

  .put('/documents/:documentId/comments/:commentId/resolved', async (c) => {
    const comment = await findComment(
      c.env.DB,
      c.req.param('documentId'),
      c.req.param('commentId'),
    );
    if (!comment) return errorResponse(c, 'not_found');
    const reviewer = c.get('reviewer');
    if (comment.parentId !== null) return errorResponse(c, 'invalid_request');
    if (comment.authorId !== reviewer.id && !reviewer.isAdmin) {
      return errorResponse(c, 'forbidden');
    }
    const body = await readJsonObject(c);
    if (typeof body?.resolved !== 'boolean') {
      return errorResponse(c, 'invalid_request');
    }
    await setCommentResolved(
      c.env.DB,
      c.req.param('documentId'),
      comment.id,
      body.resolved,
      reviewer.id,
      new Date().toISOString(),
    );
    emitLive(c, {
      type: 'comments',
      documentId: c.req.param('documentId'),
    });
    return c.body(null, 204);
  })

  .put('/documents/:documentId/approvals/:blockId', async (c) => {
    const blockId = c.req.param('blockId');
    if (!BLOCK_ID_PATTERN.test(blockId))
      return errorResponse(c, 'invalid_request');
    await addApproval(
      c.env.DB,
      c.req.param('documentId'),
      blockId,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    emitLive(c, {
      type: 'approvals',
      documentId: c.req.param('documentId'),
    });
    return c.body(null, 204);
  })

  .delete('/documents/:documentId/approvals/:blockId', async (c) => {
    const blockId = c.req.param('blockId');
    if (!BLOCK_ID_PATTERN.test(blockId))
      return errorResponse(c, 'invalid_request');
    await removeApproval(
      c.env.DB,
      c.req.param('documentId'),
      blockId,
      c.get('reviewer').id,
    );
    emitLive(c, {
      type: 'approvals',
      documentId: c.req.param('documentId'),
    });
    return c.body(null, 204);
  });
