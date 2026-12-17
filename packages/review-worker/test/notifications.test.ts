import { env } from 'cloudflare:test';
import type { Notifications } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  postComment,
  resetDatabase,
  tokenFor,
} from './helpers';

let ana: string;
let claude: string;

const feed = async (token = ana) =>
  (await (await authed(token, '/notifications')).json()) as Notifications;

async function comment(token: string, text: string, parentId?: string) {
  const response = await postComment(token, {
    blockId: 'a-1',
    text,
    parentId: parentId ?? null,
  });
  return ((await response.json()) as { id: string }).id;
}

const read = (token: string, rootId: string, lastCommentId: string) =>
  authed(token, `/documents/principios/threads/${rootId}/read`, {
    method: 'PUT',
    body: JSON.stringify({ lastCommentId }),
  });

beforeEach(async () => {
  await resetDatabase();
  ana = await tokenFor(await createReviewer('Ana'));
  claude = await tokenFor(await createReviewer('Claude', { isAgent: true }));
  await env.DB.prepare(
    `INSERT INTO documents (id, title, version, updated, content, created_at, updated_at)
     VALUES ('principios', 'Principios', '1', '1', '{}', '1', '1')`,
  ).run();
});

describe('notificaciones', () => {
  it('cuenta lo de otras personas, no lo propio', async () => {
    const root = await comment(ana, 'pregunta');
    await comment(claude, 'respuesta', root);

    const mine = await feed();
    expect(mine.unread).toBe(1);
    expect(
      mine.threads.map((t) => [t.documentTitle, t.lastAuthor, t.unread]),
    ).toEqual([['Principios', 'Claude', 1]]);
    expect((await feed(claude)).unread).toBe(1);
  });

  it('leer un hilo vale hasta lo que se vio; lo posterior sigue nuevo', async () => {
    const root = await comment(ana, 'pregunta');
    const first = await comment(claude, 'uno', root);
    await comment(claude, 'dos', root);

    expect((await read(ana, root, first)).status).toBe(204);
    expect((await feed()).unread).toBe(1);
    expect((await read(ana, root, 'no-existe')).status).toBe(404);
  });

  it('marcar todo deja en cero y conserva los hilos sin resolver', async () => {
    const root = await comment(ana, 'pregunta');
    await comment(claude, 'respuesta', root);
    await authed(ana, '/notifications/read-all', { method: 'POST' });

    const after = await feed();
    expect(after.unread).toBe(0);
    expect(after.threads).toHaveLength(1);
  });

  it('un hilo resuelto y leído no sale; uno de un documento archivado tampoco', async () => {
    const root = await comment(ana, 'pregunta');
    await authed(ana, `/documents/principios/comments/${root}/resolved`, {
      method: 'PUT',
      body: JSON.stringify({ resolved: true }),
    });
    expect((await feed()).threads).toEqual([]);

    await comment(claude, 'otro hilo');
    await env.DB.prepare("UPDATE documents SET archived_at = '1'").run();
    expect(await feed()).toEqual({ unread: 0, threads: [] });
  });
});
