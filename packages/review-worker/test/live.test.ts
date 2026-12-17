import { SELF } from 'cloudflare:test';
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

const ticket = async () =>
  (
    (await (
      await authed(token, '/live/ticket', { method: 'POST' })
    ).json()) as { ticket: string }
  ).ticket;

const open = (value: string) =>
  SELF.fetch(`https://colaboradocs.test/api/live?ticket=${value}`, {
    headers: { Upgrade: 'websocket' },
  });

beforeEach(async () => {
  await resetDatabase();
  token = await tokenFor(await createReviewer('Ana'));
});

describe('canal en vivo', () => {
  it('sin sesión no hay ticket, y sin ticket no hay conexión', async () => {
    expect((await api('/live/ticket', { method: 'POST' })).status).toBe(401);
    expect((await open('inventado')).status).toBe(401);
  });

  it('el ticket sirve una sola vez', async () => {
    const value = await ticket();
    const first = await open(value);
    expect(first.status).toBe(101);
    first.webSocket?.accept();
    first.webSocket?.close();
    expect((await open(value)).status).toBe(401);
  });

  it('avisa que hubo un comentario, sin su contenido', async () => {
    const { webSocket } = await open(await ticket());
    if (!webSocket) throw new Error('sin socket');
    const received = new Promise<string>((resolve) =>
      webSocket.addEventListener('message', (event) =>
        resolve(String(event.data)),
      ),
    );
    webSocket.accept();
    await postComment(token, { blockId: 'a-1', text: 'secreto' });
    expect(JSON.parse(await received)).toEqual({
      type: 'comments',
      documentId: 'principios',
    });
    webSocket.close();
  });
});
