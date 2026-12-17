import type { CommentFeed } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  postComment,
  resetDatabase,
  tokenFor,
} from './helpers';

let token: string;

const feed = async (query = '') =>
  (await (await authed(token, `/comments${query}`)).json()) as CommentFeed;

const comment = (text: string) => postComment(token, { blockId: 'a-1', text });

beforeEach(async () => {
  await resetDatabase();
  token = await tokenFor(await createReviewer('Claude', { isAgent: true }));
});

describe('GET /comments', () => {
  it('sin sesión no entrega nada', async () => {
    expect((await api('/comments?since=0')).status).toBe(401);
  });

  it('sin since no repasa la historia; con él trae solo lo posterior, con su documento', async () => {
    await comment('viejo');
    const start = await feed();
    expect(start.comments).toEqual([]);

    await comment('nuevo');
    const next = await feed(`?since=${start.cursor}`);
    expect(next.comments.map((c) => [c.documentId, c.text])).toEqual([
      ['principios', 'nuevo'],
    ]);
    expect((await feed(`?since=${next.cursor}`)).comments).toEqual([]);
  });

  it('rechaza un since que no es un número', async () => {
    expect((await authed(token, '/comments?since=ayer')).status).toBe(400);
  });
});
