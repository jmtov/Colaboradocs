import { env } from 'cloudflare:test';
import type {
  ReviewComment,
  Task,
  TaskComment,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  DOCUMENT,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

let admin: TestReviewer;
let ana: TestReviewer;
let adminToken: string;
let anaToken: string;

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
});

const KEY = 'clave-0001-abcdef';

function send(
  token: string,
  path: string,
  method: string,
  body: Record<string, unknown>,
  key: string | null = KEY,
) {
  return authed(token, path, {
    method,
    body: JSON.stringify(body),
    headers: key === null ? {} : { 'Idempotency-Key': key },
  });
}

async function newTask(token: string) {
  const response = await authed(token, '/tasks', {
    method: 'POST',
    body: JSON.stringify({ title: 'Escribir', dueDate: '2026-12-01' }),
  });
  return (await response.json()) as Task;
}

const storedKeys = async () =>
  (
    await env.DB.prepare('SELECT key FROM idempotency_keys').all<{
      key: string;
    }>()
  ).results.map((row) => row.key);

describe('Idempotency-Key', () => {
  it('reenviar un cambio de tarea devuelve lo mismo y no vuelve a aplicarlo ni da 409 contra su propio cambio', async () => {
    const task = await newTask(anaToken);
    const body = { title: 'Nuevo', expectedVersion: 1 };
    const first = await send(anaToken, `/tasks/${task.id}`, 'PATCH', body);
    expect(first.status).toBe(200);
    const applied = (await first.json()) as Task;
    expect(applied.version).toBe(2);

    const again = await send(anaToken, `/tasks/${task.id}`, 'PATCH', body);
    expect(again.status).toBe(200);
    expect(again.headers.get('Idempotent-Replayed')).toBe('true');
    expect(await again.json()).toEqual(applied);

    const current = (await (await authed(anaToken, '/tasks')).json()) as Task[];
    expect(current[0]?.version).toBe(2);
  });

  it('reenviar un comentario de tarea no lo duplica', async () => {
    const task = await newTask(anaToken);
    const path = `/tasks/${task.id}/comments`;
    const first = await send(anaToken, path, 'POST', { text: 'Hola' });
    const second = await send(anaToken, path, 'POST', { text: 'Hola' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(((await second.json()) as TaskComment).id).toBe(
      ((await first.json()) as TaskComment).id,
    );
    const list = (await (await authed(anaToken, path)).json()) as TaskComment[];
    expect(list).toHaveLength(1);
  });

  it('reenviar un comentario de un bloque no lo duplica', async () => {
    const path = `/documents/${DOCUMENT}/comments`;
    const body = { blockId: 'quienes-abc', text: 'Ojo', parentId: null };
    const first = await send(anaToken, path, 'POST', body);
    const second = await send(anaToken, path, 'POST', body);
    expect(((await second.json()) as ReviewComment).id).toBe(
      ((await first.json()) as ReviewComment).id,
    );
    const snapshot = (await (
      await authed(anaToken, `/documents/${DOCUMENT}/review`)
    ).json()) as { comments: ReviewComment[] };
    expect(snapshot.comments).toHaveLength(1);
  });

  it('sin la cabecera todo sigue como antes: cada envío cuenta', async () => {
    const task = await newTask(anaToken);
    const path = `/tasks/${task.id}/comments`;
    await send(anaToken, path, 'POST', { text: 'Uno' }, null);
    await send(anaToken, path, 'POST', { text: 'Uno' }, null);
    const list = (await (await authed(anaToken, path)).json()) as TaskComment[];
    expect(list).toHaveLength(2);
    expect(await storedKeys()).toEqual([]);
  });

  it('claves distintas son operaciones distintas', async () => {
    const task = await newTask(anaToken);
    const path = `/tasks/${task.id}/comments`;
    await send(anaToken, path, 'POST', { text: 'Uno' }, 'clave-aaaa-0001');
    await send(anaToken, path, 'POST', { text: 'Uno' }, 'clave-bbbb-0002');
    const list = (await (await authed(anaToken, path)).json()) as TaskComment[];
    expect(list).toHaveLength(2);
  });

  it('rechaza una clave mal formada', async () => {
    const task = await newTask(anaToken);
    for (const bad of [
      'corta',
      'con espacios por todos lados',
      'x'.repeat(65),
    ]) {
      const response = await send(
        anaToken,
        `/tasks/${task.id}/comments`,
        'POST',
        { text: 'Hola' },
        bad,
      );
      expect(response.status).toBe(400);
    }
  });

  it('la misma clave en otra operación se rechaza', async () => {
    const task = await newTask(anaToken);
    await send(anaToken, `/tasks/${task.id}/comments`, 'POST', {
      text: 'Hola',
    });
    const other = await send(anaToken, `/tasks/${task.id}`, 'PATCH', {
      done: true,
    });
    expect(other.status).toBe(400);
  });

  it('la clave es de quien la usa: otra persona con la misma no recibe lo de la primera', async () => {
    const task = await newTask(adminToken);
    const path = `/tasks/${task.id}/comments`;
    const first = await send(adminToken, path, 'POST', { text: 'Del admin' });
    const second = await send(anaToken, path, 'POST', { text: 'De Ana' });
    expect(second.headers.get('Idempotent-Replayed')).toBeNull();
    expect(((await second.json()) as TaskComment).text).toBe('De Ana');
    expect(first.status).toBe(201);
  });

  it('un rechazo no se recuerda: arreglado lo que faltaba, reintentar con la misma clave se aplica', async () => {
    const task = await newTask(adminToken);
    await send(
      adminToken,
      `/tasks/${task.id}`,
      'PATCH',
      { title: 'Otra persona' },
      null,
    );
    const path = `/tasks/${task.id}`;
    const stale = await send(adminToken, path, 'PATCH', {
      title: 'Mío',
      expectedVersion: 1,
    });
    expect(stale.status).toBe(409);
    expect(await storedKeys()).toEqual([]);

    const fixed = await send(adminToken, path, 'PATCH', {
      title: 'Mío',
      expectedVersion: 2,
    });
    expect(fixed.status).toBe(200);
    expect(fixed.headers.get('Idempotent-Replayed')).toBeNull();
    expect(((await fixed.json()) as Task).title).toBe('Mío');
  });

  it('una petición inválida tampoco se recuerda', async () => {
    const task = await newTask(anaToken);
    const path = `/tasks/${task.id}/comments`;
    expect((await send(anaToken, path, 'POST', { text: '' })).status).toBe(400);
    expect((await send(anaToken, path, 'POST', { text: 'Ya sí' })).status).toBe(
      201,
    );
  });

  it('las claves viejas (más de 30 días) se purgan al guardar una nueva', async () => {
    await env.DB.prepare(
      `INSERT INTO idempotency_keys (reviewer_id, key, method, path, status, body, created_at)
       VALUES (?, 'clave-vieja-001', 'POST', '/x', 201, '{}', '2026-01-01T00:00:00.000Z')`,
    )
      .bind(ana.id)
      .run();
    const task = await newTask(anaToken);
    await send(anaToken, `/tasks/${task.id}/comments`, 'POST', {
      text: 'Hola',
    });
    expect(await storedKeys()).toEqual([KEY]);
  });
});
