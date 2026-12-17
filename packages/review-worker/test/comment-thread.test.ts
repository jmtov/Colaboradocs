import { env } from 'cloudflare:test';
import type {
  CommentFeed,
  CommentThreadData,
  ReviewSnapshot,
  TaskComment,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  DOCUMENT,
  postComment,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

const TASK = 'una-tarea';

let admin: string;
let ana: string;
let luis: string;
let agent: string;
let anaPerson: TestReviewer;

const send = (token: string, method: string, path: string, body?: unknown) =>
  authed(token, path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const json = async <T>(token: string, path: string) =>
  (await (await authed(token, path)).json()) as T;

const idOf = async (response: Response) => {
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
};

const onTask = async (token: string, text: string, parentId?: string) =>
  idOf(
    await send(token, 'POST', `/tasks/${TASK}/comments`, { text, parentId }),
  );

const onDocument = async (token: string, text: string) =>
  idOf(
    await postComment(token, {
      blockId: 'a-1',
      text,
      blockExcerpt: 'El párrafo',
    }),
  );

const thread = (token: string, id: string) =>
  authed(token, `/comments/${id}/thread`);

const reply = (token: string, id: string, text: unknown, key?: string) =>
  authed(token, `/comments/${id}/replies`, {
    method: 'POST',
    body: JSON.stringify({ text }),
    ...(key ? { headers: { 'Idempotency-Key': key } } : {}),
  });

const stored = (id: string) =>
  env.DB.prepare(
    'SELECT entity_kind, entity_id, anchor, excerpt, parent_id, text FROM comments WHERE id = ?',
  )
    .bind(id)
    .first();

const count = async () => {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM comments').first<{
    n: number;
  }>();
  return row?.n;
};

beforeEach(async () => {
  await resetDatabase();
  admin = await tokenFor(await createReviewer('Admin', { isAdmin: true }));
  anaPerson = await createReviewer('Ana');
  ana = await tokenFor(anaPerson);
  luis = await tokenFor(await createReviewer('Luis'));
  agent = await tokenFor(await createReviewer('Claude', { isAgent: true }));
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO documents (id, title, version, updated, content, created_at, updated_at)
       VALUES (?, 'Principios', '1', '1', '{"sections":[]}', '1', '1')`,
    ).bind(DOCUMENT),
    env.DB.prepare(
      `INSERT INTO tasks (id, title, assignee_id, due_date, created_by, created_at)
       VALUES (?, 'Algo', ?, '2026-12-20', ?, '2026-12-01T00:00:00Z')`,
    ).bind(TASK, anaPerson.id, anaPerson.id),
  ]);
});

describe('GET /comments/:id/thread', () => {
  it('sin sesión no entrega nada', async () => {
    const root = await onTask(ana, 'Raíz');
    expect((await api(`/comments/${root}/thread`)).status).toBe(401);
  });

  it('desde cualquier comentario trae el hilo entero, la raíz primero, y de qué es', async () => {
    const root = await onTask(ana, 'Raíz');
    const first = await onTask(luis, 'Primera', root);
    const nested = await onTask(ana, 'A la primera', first);
    await onTask(ana, 'Otro hilo');
    const body = (await (
      await thread(agent, nested)
    ).json()) as CommentThreadData;
    expect(body.entity).toEqual({
      kind: 'task',
      id: TASK,
      title: 'Algo',
      path: '/tareas',
    });
    expect(body.comments.map((c) => [c.text, c.parentId])).toEqual([
      ['Raíz', null],
      ['Primera', root],
      ['A la primera', first],
    ]);
  });

  it('de un documento trae el párrafo comentado', async () => {
    const root = await onDocument(ana, 'En el documento');
    const body = (await (
      await thread(agent, root)
    ).json()) as CommentThreadData;
    expect(body.entity).toMatchObject({ kind: 'document', id: DOCUMENT });
    expect(body.comments.map((c) => c.excerpt)).toEqual(['El párrafo']);
  });

  it('un id que no existe es 404', async () => {
    expect((await thread(agent, 'no-existe')).status).toBe(404);
  });

  it('lo archivado o borrado no se entrega ni sale en las novedades, y el cursor avanza', async () => {
    const inDocument = await onDocument(ana, 'En el documento');
    const inTask = await onTask(ana, 'En la tarea');
    await env.DB.prepare("UPDATE documents SET archived_at = '2'").run();
    expect((await send(admin, 'DELETE', `/tasks/${TASK}`)).status).toBe(204);
    expect((await thread(agent, inDocument)).status).toBe(404);
    expect((await thread(agent, inTask)).status).toBe(404);
    const feed = await json<CommentFeed>(agent, '/comments?since=0');
    expect(feed.comments).toEqual([]);
    expect(feed.cursor).toBeGreaterThan(0);
  });
});

describe('POST /comments/:id/replies', () => {
  it('sin sesión no escribe nada', async () => {
    const root = await onTask(ana, 'Raíz');
    const response = await api(`/comments/${root}/replies`, {
      method: 'POST',
      body: JSON.stringify({ text: 'x' }),
    });
    expect(response.status).toBe(401);
    expect(await count()).toBe(1);
  });

  it('responder a una respuesta cuelga de la raíz', async () => {
    const root = await onTask(ana, 'Raíz');
    const first = await onTask(luis, 'Primera', root);
    const id = await idOf(await reply(agent, first, '  Listo  '));
    expect(await stored(id)).toMatchObject({
      entity_kind: 'task',
      entity_id: TASK,
      parent_id: root,
      text: 'Listo',
    });
    const list = await json<TaskComment[]>(ana, `/tasks/${TASK}/comments`);
    expect(list.map((c) => c.text)).toContain('Listo');
  });

  it('en un documento hereda el bloque y la cita, y se ve en la revisión', async () => {
    const root = await onDocument(ana, 'Raíz');
    const id = await idOf(await reply(agent, root, 'Hecho'));
    expect(await stored(id)).toMatchObject({
      entity_kind: 'document',
      entity_id: DOCUMENT,
      anchor: 'a-1',
      excerpt: 'El párrafo',
      parent_id: root,
    });
    const review = await json<ReviewSnapshot>(
      ana,
      `/documents/${DOCUMENT}/review`,
    );
    expect(review.comments.map((c) => c.text)).toEqual(['Raíz', 'Hecho']);
  });

  it('rechaza texto vacío, que no sea texto o demasiado largo', async () => {
    const root = await onTask(ana, 'Raíz');
    for (const text of ['   ', 5, undefined, 'x'.repeat(2001)]) {
      expect((await reply(agent, root, text)).status).toBe(400);
    }
    expect((await reply(agent, root, 'x'.repeat(2000))).status).toBe(201);
    expect(await count()).toBe(2);
  });

  it('a un id que no existe, o a algo ya borrado, es 404 y no escribe', async () => {
    const root = await onTask(ana, 'Raíz');
    expect((await reply(agent, 'no-existe', 'x')).status).toBe(404);
    expect((await send(admin, 'DELETE', `/tasks/${TASK}`)).status).toBe(204);
    expect((await reply(agent, root, 'x')).status).toBe(404);
    expect(await count()).toBe(1);
  });

  it('reenviar con la misma clave no duplica; la misma clave en otro comentario se rechaza', async () => {
    const root = await onTask(ana, 'Raíz');
    const other = await onTask(ana, 'Otra raíz');
    const key = 'clave-de-prueba-1';
    const first = await idOf(await reply(agent, root, 'Una vez', key));
    const again = await idOf(await reply(agent, root, 'Una vez', key));
    expect(again).toBe(first);
    expect((await reply(agent, other, 'Una vez', key)).status).toBe(400);
    expect(await count()).toBe(3);
  });
});

describe('PUT /tasks/:id/comments/:commentId/resolved', () => {
  const resolve = (token: string, id: string, body: unknown, task = TASK) =>
    send(token, 'PUT', `/tasks/${task}/comments/${id}/resolved`, body);
  const root = async (id: string) =>
    (await json<TaskComment[]>(ana, `/tasks/${TASK}/comments`)).find(
      (c) => c.id === id,
    );

  it('quien la escribió la resuelve y la reabre; queda quién y cuándo', async () => {
    const id = await onTask(luis, 'Raíz');
    expect((await resolve(luis, id, { resolved: true })).status).toBe(204);
    expect(await root(id)).toMatchObject({
      resolved: true,
      resolvedByName: 'Luis',
      resolvedAt: expect.any(String),
    });
    expect((await resolve(luis, id, { resolved: false })).status).toBe(204);
    expect(await root(id)).toMatchObject({
      resolved: false,
      resolvedAt: null,
    });
  });

  it('un admin resuelve el de cualquiera; otra persona no', async () => {
    const id = await onTask(luis, 'Raíz');
    expect((await resolve(ana, id, { resolved: true })).status).toBe(403);
    expect(await root(id)).toMatchObject({ resolved: false });
    expect((await resolve(admin, id, { resolved: true })).status).toBe(204);
    expect(await root(id)).toMatchObject({ resolvedByName: 'Admin' });
  });

  it('solo la raíz, con un valor válido y por la ruta de su tarea', async () => {
    const id = await onTask(luis, 'Raíz');
    const answer = await onTask(luis, 'Respuesta', id);
    expect((await resolve(luis, answer, { resolved: true })).status).toBe(400);
    expect((await resolve(luis, id, { resolved: 'sí' })).status).toBe(400);
    expect((await resolve(luis, 'no-existe', { resolved: true })).status).toBe(
      404,
    );
    expect(
      (await resolve(luis, id, { resolved: true }, 'no-existe')).status,
    ).toBe(404);
    const elsewhere = await onDocument(luis, 'En el documento');
    expect((await resolve(luis, elsewhere, { resolved: true })).status).toBe(
      404,
    );
    expect(await root(id)).toMatchObject({ resolved: false });
  });

  it('no se responde en una tarea a un comentario de otra cosa', async () => {
    const elsewhere = await onDocument(luis, 'En el documento');
    for (const parentId of [elsewhere, 'no-existe', 7]) {
      const response = await send(luis, 'POST', `/tasks/${TASK}/comments`, {
        text: 'x',
        parentId,
      });
      expect(response.status).toBe(400);
    }
  });
});
