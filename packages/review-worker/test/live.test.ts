import { SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('avisa que se publicó un documento y quién lo publicó', async () => {
    const admin = await tokenFor(
      await createReviewer('Root', { isAdmin: true }),
    );
    const { webSocket } = await open(await ticket());
    if (!webSocket) throw new Error('sin socket');
    const events: unknown[] = [];
    webSocket.addEventListener('message', (event) =>
      events.push(JSON.parse(String(event.data))),
    );
    webSocket.accept();

    const content = {
      id: 'mi-doc',
      title: 'Documento',
      version: '0.1',
      updated: '2026-11-10',
      sources: [],
      sections: [
        {
          id: 'intro',
          num: '1',
          title: 'Introducción',
          status: 'borrador',
          html: '<p>Hola</p>',
        },
      ],
    };
    const send = async (method: string, path: string, body: object) => {
      const response = await authed(admin, `/admin/documents/mi-doc${path}`, {
        method,
        body: JSON.stringify(body),
      });
      expect(response.ok).toBe(true);
    };
    // Las dos formas de publicar: subir el documento y publicar su borrador.
    await send('PUT', '', content);
    await send('PUT', '/draft', {
      content: { ...content, version: '0.2' },
      expectedRevision: 0,
    });
    await send('POST', '/publish', { expectedRevision: 1 });

    const published = {
      type: 'document',
      documentId: 'mi-doc',
      actorName: 'Root',
    };
    await vi.waitFor(() => expect(events).toEqual([published, published]));
    webSocket.close();
  });

  it('avisa de una tarea nueva y de un comentario en ella', async () => {
    const admin = await tokenFor(
      await createReviewer('Root', { isAdmin: true }),
    );
    const { webSocket } = await open(await ticket());
    if (!webSocket) throw new Error('sin socket');
    const events: unknown[] = [];
    webSocket.addEventListener('message', (event) =>
      events.push(JSON.parse(String(event.data))),
    );
    webSocket.accept();

    const post = async (path: string, body: object) =>
      (await (
        await authed(admin, path, {
          method: 'POST',
          body: JSON.stringify(body),
        })
      ).json()) as { id: string };
    const task = await post('/tasks', { title: 'Volantes' });
    await post(`/tasks/${task.id}/comments`, { text: 'hola' });

    const tasks = { type: 'tasks', documentId: '' };
    await vi.waitFor(() => expect(events).toEqual([tasks, tasks]));
    webSocket.close();
  });
});
