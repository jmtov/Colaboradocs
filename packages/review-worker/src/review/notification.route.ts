import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import {
  listNotifications,
  markAllRead,
  markChangeRead,
  markThreadRead,
} from '@/review/notification.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';

/** Lo que pide atención en todos los documentos, y hasta dónde ha leído cada quien. */
export const notificationRoute = new Hono<AppEnv>()
  .get('/notifications', requireReviewer, async (c) =>
    c.json(await listNotifications(c.env.DB, c.get('reviewer').id)),
  )

  .post('/notifications/read-all', requireReviewer, async (c) => {
    await markAllRead(c.env.DB, c.get('reviewer').id);
    return c.body(null, 204);
  })

  .put('/documents/:documentId/changes/read', async (c) => {
    const body = await readJsonObject(c);
    const seq = body?.seq;
    if (typeof seq !== 'number' || !Number.isInteger(seq)) {
      return errorResponse(c, 'invalid_request');
    }
    await markChangeRead(
      c.env.DB,
      c.get('reviewer').id,
      c.req.param('documentId'),
      seq,
    );
    return c.body(null, 204);
  })

  // La sesión la exige el guard de `/documents/:documentId/*`.
  .put('/documents/:documentId/threads/:threadId/read', async (c) => {
    const body = await readJsonObject(c);
    if (typeof body?.lastCommentId !== 'string') {
      return errorResponse(c, 'invalid_request');
    }
    const marked = await markThreadRead(
      c.env.DB,
      c.get('reviewer').id,
      c.req.param('documentId'),
      c.req.param('threadId'),
      body.lastCommentId,
    );
    return marked ? c.body(null, 204) : errorResponse(c, 'not_found');
  });
