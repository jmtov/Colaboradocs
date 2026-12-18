import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { findAvatarVersion } from '@/access/reviewers.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse } from '@/shared/http.utils';
import { liveHub } from '@/shared/live.utils';

/** El canal en vivo: se pide un ticket con la sesión y con él se abre el WebSocket. */
export const liveRoute = new Hono<AppEnv>()
  .post('/live/ticket', requireReviewer, async (c) => {
    const hub = liveHub(c.env);
    if (!hub) return errorResponse(c, 'not_found');
    const { id, name, isAgent } = c.get('reviewer');
    const avatarAt = await findAvatarVersion(c.env.DB, id);
    return c.json({
      ticket: await hub.issueTicket({ id, name, isAgent, avatarAt }),
    });
  })

  .get('/live', (c) => {
    const hub = liveHub(c.env);
    if (!hub) return errorResponse(c, 'not_found');
    return hub.fetch(c.req.raw);
  });
