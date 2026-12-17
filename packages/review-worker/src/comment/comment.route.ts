import {
  type CommentEntity,
  type CommentFeed,
  type CommentThreadData,
  type FeedComment,
  MAX_COMMENT_LENGTH,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { COMMENTABLE, describeEntity } from '@/comment/comment.entities';
import {
  insertReply,
  latestCommentCursor,
  listCommentsSince,
  listThread,
  type StoredComment,
} from '@/comment/comment.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { idempotent } from '@/shared/idempotency.middleware';
import { emitLive } from '@/shared/live.utils';

const toFeedComment = (comment: StoredComment): FeedComment => ({
  id: comment.id,
  parentId: comment.parentId,
  authorName: comment.authorName,
  text: comment.text,
  excerpt: comment.excerpt,
});

/** Los comentarios sin importar de qué son: lo que usa un agente para enterarse y responder. */
export const commentRoute = new Hono<AppEnv>()
  // Sin `since` no se repasa la historia: devuelve solo el cursor de donde empezar.
  .get('/comments', requireReviewer, async (c) => {
    const since = c.req.query('since');
    if (since === undefined) {
      const cursor = await latestCommentCursor(c.env.DB);
      return c.json({ cursor, comments: [] } satisfies CommentFeed);
    }
    if (!/^\d{1,15}$/.test(since)) return errorResponse(c, 'invalid_request');
    const found = await listCommentsSince(c.env.DB, Number(since));
    const comments: CommentFeed['comments'] = [];
    // Cada cosa se consulta una vez: D1 limita las consultas por petición y aquí llegan hasta 100.
    const entities = new Map<string, CommentEntity | null>();
    for (const comment of found) {
      const key = `${comment.entityKind}:${comment.entityId}`;
      let entity = entities.get(key);
      if (entity === undefined) {
        entity = await describeEntity(
          c.env.DB,
          comment.entityKind,
          comment.entityId,
          c.get('reviewer'),
        );
        entities.set(key, entity);
      }
      if (entity) comments.push({ ...toFeedComment(comment), entity });
    }
    // El cursor pasa también por lo que no se muestra, para no volver a leerlo.
    const cursor = found.at(-1)?.seq ?? Number(since);
    return c.json({ cursor, comments } satisfies CommentFeed);
  })

  .get('/comments/:commentId/thread', requireReviewer, async (c) => {
    const thread = await listThread(c.env.DB, c.req.param('commentId'));
    const [root] = thread;
    const entity =
      root &&
      (await describeEntity(
        c.env.DB,
        root.entityKind,
        root.entityId,
        c.get('reviewer'),
      ));
    if (!entity) return errorResponse(c, 'not_found');
    return c.json({
      entity,
      comments: thread.map(toFeedComment),
    } satisfies CommentThreadData);
  })

  .post(
    '/comments/:commentId/replies',
    requireReviewer,
    idempotent,
    async (c) => {
      const reviewer = c.get('reviewer');
      const [root] = await listThread(c.env.DB, c.req.param('commentId'));
      const entity =
        root &&
        (await describeEntity(
          c.env.DB,
          root.entityKind,
          root.entityId,
          reviewer,
        ));
      if (!root || !entity) return errorResponse(c, 'not_found');
      const kind = COMMENTABLE[entity.kind];
      const body = await readJsonObject(c);
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > MAX_COMMENT_LENGTH) {
        return errorResponse(c, 'invalid_request');
      }
      const id = crypto.randomUUID();
      await insertReply(
        c.env.DB,
        root,
        { id, authorId: reviewer.id, text },
        new Date().toISOString(),
      );
      emitLive(c, kind.liveEvent(entity.id));
      return c.json({ id }, 201);
    },
  );
