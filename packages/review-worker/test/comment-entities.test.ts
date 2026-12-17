import { env } from 'cloudflare:test';
import type {
  CommentFeed,
  Notifications,
  ReviewSnapshot,
  TaskComment,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  DOCUMENT,
  postComment,
  resetDatabase,
  tokenFor,
} from './helpers';

// La tarea lleva el mismo id que el documento: así solo `entity_kind` los separa.
const TASK = DOCUMENT;

let ana: string;
let luis: string;

const json = async <T>(token: string, path: string) =>
  (await (await authed(token, path)).json()) as T;

const send = (token: string, method: string, path: string, body?: unknown) =>
  authed(token, path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

async function onDocument(token: string, text: string) {
  const response = await postComment(token, { blockId: 'a-1', text });
  return ((await response.json()) as { id: string }).id;
}

async function onTask(token: string, text: string) {
  const response = await send(token, 'POST', `/tasks/${TASK}/comments`, {
    text,
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as TaskComment).id;
}

const review = () => json<ReviewSnapshot>(ana, `/documents/${DOCUMENT}/review`);
const taskList = () => json<TaskComment[]>(ana, `/tasks/${TASK}/comments`);
const feed = () => json<Notifications>(ana, '/notifications');
const since = (cursor: number) =>
  json<CommentFeed>(ana, `/comments?since=${cursor}`);
const counters = async () => {
  const [first] = await json<{ comments: number; openThreads: number }[]>(
    ana,
    '/documents',
  );
  return first && [first.comments, first.openThreads];
};

beforeEach(async () => {
  await resetDatabase();
  const created = await createReviewer('Ana');
  ana = await tokenFor(created);
  luis = await tokenFor(await createReviewer('Luis'));
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO documents (id, title, version, updated, content, created_at, updated_at)
       VALUES (?, 'Principios', '1', '1', '{"sections":[]}', '1', '1')`,
    ).bind(DOCUMENT),
    env.DB.prepare(
      `INSERT INTO tasks (id, title, assignee_id, due_date, created_by, created_at)
       VALUES (?, 'Algo', ?, '2026-12-20', ?, '2026-12-01T00:00:00Z')`,
    ).bind(TASK, created.id, created.id),
  ]);
});

describe('comentarios de documentos y de tareas en la misma tabla', () => {
  it('uno de tarea no aparece en el documento, sus contadores ni los avisos de hilos; en las novedades sale como tarea', async () => {
    const task = await onTask(luis, '@Ana en la tarea');
    expect((await review()).comments).toEqual([]);
    expect(await counters()).toEqual([0, 0]);
    expect((await since(0)).comments.map((c) => c.entity)).toEqual([
      { kind: 'task', id: TASK, title: 'Algo', path: '/tareas' },
    ]);
    const notices = await feed();
    expect(notices.threads).toEqual([]);
    expect(notices.tasks.map((n) => n.text)).toEqual(['@Ana en la tarea']);
    expect(notices.unread).toBe(1);

    const base = `/documents/${DOCUMENT}`;
    expect(
      (
        await send(ana, 'PUT', `${base}/threads/${task}/read`, {
          lastCommentId: task,
        })
      ).status,
    ).toBe(404);
    expect(
      (await send(luis, 'DELETE', `${base}/comments/${task}`)).status,
    ).toBe(404);
    expect(
      (await send(luis, 'PATCH', `${base}/comments/${task}`, { text: 'x' }))
        .status,
    ).toBe(404);
    const reply = await postComment(ana, {
      blockId: 'a-1',
      text: 'respuesta',
      parentId: task,
    });
    expect(reply.status).toBe(400);
  });

  it('uno de documento no aparece en la tarea ni se toca por sus rutas, y borrarla no lo vacía', async () => {
    const root = await onDocument(luis, 'en el documento');
    expect(await taskList()).toEqual([]);
    expect((await feed()).tasks).toEqual([]);
    const path = `/tasks/${TASK}/comments/${root}`;
    expect((await send(luis, 'PATCH', path, { text: 'x' })).status).toBe(404);
    expect((await send(luis, 'DELETE', path)).status).toBe(404);
    expect((await send(ana, 'DELETE', `/tasks/${TASK}`)).status).toBe(204);
    expect((await review()).comments.map((c) => c.text)).toEqual([
      'en el documento',
    ]);
  });

  it('las novedades siguen desde un cursor tomado después de comentar una tarea', async () => {
    await onTask(luis, 'en la tarea');
    const { cursor } = await json<CommentFeed>(ana, '/comments');
    await onDocument(luis, 'nuevo');
    expect((await since(cursor)).comments.map((c) => c.text)).toEqual([
      'nuevo',
    ]);
  });

  it('el borrado de uno de tarea es suave: se lista sin texto, no se edita, no avisa y no libera el cursor', async () => {
    await onTask(luis, 'queda');
    const gone = await onTask(luis, 'se va');
    const seqOf = async (id: string) =>
      await env.DB.prepare(
        'SELECT rowid AS seq, text FROM comments WHERE id = ?',
      )
        .bind(id)
        .first<{ seq: number; text: string | null }>();
    const path = `/tasks/${TASK}/comments/${gone}`;
    expect((await send(luis, 'DELETE', path)).status).toBe(204);

    const deleted = await seqOf(gone);
    expect(deleted).toMatchObject({ text: null });
    expect((await taskList()).map((c) => c.text)).toEqual(['queda', null]);
    expect((await send(luis, 'PATCH', path, { text: 'vuelve' })).status).toBe(
      404,
    );
    expect((await send(luis, 'DELETE', path)).status).toBe(404);
    expect((await feed()).tasks.map((n) => [n.text, n.unread])).toEqual([
      ['queda', 1],
    ]);

    const next = await seqOf(await onTask(luis, 'otro'));
    expect(Number(next?.seq)).toBeGreaterThan(Number(deleted?.seq));
  });
});
