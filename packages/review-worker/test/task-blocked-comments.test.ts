import { env } from 'cloudflare:test';
import type { Task, TaskComment } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

let admin: TestReviewer;
let ana: TestReviewer;
let luis: TestReviewer;
let adminToken: string;
let anaToken: string;
let luisToken: string;

const send = (
  token: string,
  method: string,
  path: string,
  body?: Record<string, unknown>,
) =>
  authed(token, path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

/** Una tarea que creó Ana y que un admin pasó a Luis. */
async function anaTaskForLuis() {
  const created = await send(anaToken, 'POST', '/tasks', {
    title: 'Redactar el borrador',
    dueDate: '2026-12-20',
  });
  const task = (await created.json()) as Task;
  const moved = await send(adminToken, 'PATCH', `/tasks/${task.id}`, {
    assigneeId: luis.id,
  });
  expect(moved.status).toBe(200);
  return (await moved.json()) as Task;
}

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  luis = await createReviewer('Luis');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
});

describe('tarea bloqueada', () => {
  it('quien la tiene la marca bloqueada con un motivo y la desbloquea', async () => {
    const task = await anaTaskForLuis();
    expect(task.blockedReason).toBeNull();
    const blocked = await send(luisToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: '  Falta el audio del podcast ',
    });
    expect(blocked.status).toBe(200);
    expect(((await blocked.json()) as Task).blockedReason).toBe(
      'Falta el audio del podcast',
    );
    const freed = await send(luisToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: null,
    });
    expect(((await freed.json()) as Task).blockedReason).toBeNull();
  });

  it('un motivo vacío quita el bloqueo, y uno demasiado largo se rechaza', async () => {
    const task = await anaTaskForLuis();
    await send(luisToken, 'PATCH', `/tasks/${task.id}`, { blockedReason: 'X' });
    const empty = await send(luisToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: '   ',
    });
    expect(((await empty.json()) as Task).blockedReason).toBeNull();
    const long = await send(luisToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: 'x'.repeat(201),
    });
    expect(long.status).toBe(400);
  });

  it('quien creó la tarea pero no la tiene no la bloquea; un admin sí', async () => {
    const task = await anaTaskForLuis();
    const denied = await send(anaToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: 'No va',
    });
    expect(denied.status).toBe(403);
    const ok = await send(adminToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: 'Esperando',
    });
    expect(ok.status).toBe(200);
  });

  it('las listas traen el motivo', async () => {
    const task = await anaTaskForLuis();
    await send(luisToken, 'PATCH', `/tasks/${task.id}`, {
      blockedReason: 'Esperando',
    });
    const list = (await (
      await authed(anaToken, '/tasks?scope=team')
    ).json()) as Task[];
    expect(list[0]?.blockedReason).toBe('Esperando');
  });
});

describe('comentarios de una tarea', () => {
  const comment = (token: string, taskId: string, text: string) =>
    send(token, 'POST', `/tasks/${taskId}/comments`, { text });
  const list = async (token: string, taskId: string) =>
    (await (
      await authed(token, `/tasks/${taskId}/comments`)
    ).json()) as TaskComment[];

  it('cualquier persona comenta y los comentarios salen en orden de llegada', async () => {
    const task = await anaTaskForLuis();
    expect((await comment(luisToken, task.id, 'Primero')).status).toBe(201);
    expect((await comment(anaToken, task.id, ' Segundo ')).status).toBe(201);
    const comments = await list(adminToken, task.id);
    expect(comments.map((item) => item.text)).toEqual(['Primero', 'Segundo']);
    expect(comments.map((item) => item.authorName)).toEqual(['Luis', 'Ana']);
  });

  it('rechaza un comentario vacío o demasiado largo, y una tarea que no existe', async () => {
    const task = await anaTaskForLuis();
    expect((await comment(luisToken, task.id, '   ')).status).toBe(400);
    expect((await comment(luisToken, task.id, 'x'.repeat(2000))).status).toBe(
      201,
    );
    expect((await comment(luisToken, task.id, 'x'.repeat(2001))).status).toBe(
      400,
    );
    expect((await comment(luisToken, 'no-existe', 'Hola')).status).toBe(404);
    expect((await authed(luisToken, '/tasks/no-existe/comments')).status).toBe(
      404,
    );
  });

  it('borra el suyo; el de otra persona, solo un admin', async () => {
    const task = await anaTaskForLuis();
    const mine = (await (
      await comment(luisToken, task.id, 'Mío')
    ).json()) as TaskComment;
    const path = `/tasks/${task.id}/comments/${mine.id}`;
    expect((await send(anaToken, 'DELETE', path)).status).toBe(403);
    expect((await send(adminToken, 'DELETE', path)).status).toBe(204);
    const second = (await (
      await comment(luisToken, task.id, 'Otro')
    ).json()) as TaskComment;
    expect(
      (
        await send(
          luisToken,
          'DELETE',
          `/tasks/${task.id}/comments/${second.id}`,
        )
      ).status,
    ).toBe(204);
    // Quedan en la lista, sin texto: «Comentario eliminado».
    expect((await list(luisToken, task.id)).map((c) => c.text)).toEqual([
      null,
      null,
    ]);
  });

  it('edita el suyo y queda marcado como editado; el de otra persona no, ni siendo admin', async () => {
    const task = await anaTaskForLuis();
    const mine = (await (
      await comment(luisToken, task.id, 'Antes')
    ).json()) as TaskComment;
    expect(mine.editedAt).toBeNull();
    const path = `/tasks/${task.id}/comments/${mine.id}`;
    const edited = await send(luisToken, 'PATCH', path, { text: ' Después ' });
    expect(edited.status).toBe(200);
    const after = (await edited.json()) as TaskComment;
    expect(after.text).toBe('Después');
    expect(after.editedAt).not.toBeNull();
    expect(
      (await send(anaToken, 'PATCH', path, { text: 'Ajeno' })).status,
    ).toBe(403);
    expect(
      (await send(adminToken, 'PATCH', path, { text: 'Ajeno' })).status,
    ).toBe(403);
    expect((await send(luisToken, 'PATCH', path, { text: '  ' })).status).toBe(
      400,
    );
    expect((await list(luisToken, task.id))[0]?.text).toBe('Después');
  });

  it('el comentario trae el municipio de quien lo escribió', async () => {
    const task = await anaTaskForLuis();
    await comment(luisToken, task.id, 'Hola');
    const [first] = await list(anaToken, task.id);
    expect(first).toHaveProperty('authorMunicipality');
    expect(first).toHaveProperty('authorAvatarAt', null);
  });

  it('un comentario no se borra por la ruta de otra tarea', async () => {
    const one = await anaTaskForLuis();
    const two = await anaTaskForLuis();
    const made = (await (
      await comment(luisToken, one.id, 'Hola')
    ).json()) as TaskComment;
    expect(
      (await send(adminToken, 'DELETE', `/tasks/${two.id}/comments/${made.id}`))
        .status,
    ).toBe(404);
  });

  it('borrar la tarea se lleva sus comentarios', async () => {
    const task = await anaTaskForLuis();
    await comment(luisToken, task.id, 'Hola');
    expect((await send(anaToken, 'DELETE', `/tasks/${task.id}`)).status).toBe(
      204,
    );
    const left = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM comments WHERE entity_kind = 'task' AND text IS NOT NULL",
    ).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});
