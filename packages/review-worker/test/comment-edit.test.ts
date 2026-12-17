import { env } from 'cloudflare:test';
import type { ReviewSnapshot } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  postComment,
  resetDatabase,
  tokenFor,
} from './helpers';

let ana: string;
let admin: string;
let id: string;

const edit = (token: string, text: string, commentId = id) =>
  authed(token, `/documents/principios/comments/${commentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ text }),
  });

const stored = async () => {
  const response = await authed(ana, '/documents/principios/review');
  const { comments } = (await response.json()) as ReviewSnapshot;
  return comments.map((c) => [c.text, c.editedAt !== null]);
};

beforeEach(async () => {
  await resetDatabase();
  ana = await tokenFor(await createReviewer('Ana'));
  admin = await tokenFor(await createReviewer('Root', { isAdmin: true }));
  const response = await postComment(ana, { blockId: 'a-1', text: 'antes' });
  id = ((await response.json()) as { id: string }).id;
});

describe('editar un comentario', () => {
  it('quien lo escribió cambia el texto y queda marcado como editado', async () => {
    expect(await stored()).toEqual([['antes', false]]);
    expect((await edit(ana, '  después  ')).status).toBe(204);
    expect(await stored()).toEqual([['después', true]]);
  });

  it('nadie más puede, ni un admin', async () => {
    expect((await edit(admin, 'otro')).status).toBe(403);
    expect(await stored()).toEqual([['antes', false]]);
  });

  it('ni vacío, ni uno borrado, ni uno que no existe', async () => {
    expect((await edit(ana, '   ')).status).toBe(400);
    expect((await edit(ana, 'x', 'no-existe')).status).toBe(404);
    await env.DB.prepare('UPDATE comments SET text = NULL').run();
    expect((await edit(ana, 'revivir')).status).toBe(404);
  });
});
