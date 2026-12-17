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

let anaId: string;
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
  const created = await createReviewer('Ana');
  anaId = created.id;
  ana = await tokenFor(created);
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

    const other = await comment(ana, 'otro hilo');
    await comment(claude, 'sigue', other);
    await env.DB.prepare("UPDATE documents SET archived_at = '1'").run();
    expect(await feed()).toEqual({ unread: 0, changes: [], threads: [] });
  });

  it('no avisa de un hilo ajeno, tampoco a un admin', async () => {
    await comment(claude, 'entre otros');
    const admin = await tokenFor(
      await createReviewer('Root', { isAdmin: true }),
    );
    expect(await feed()).toEqual({ unread: 0, changes: [], threads: [] });
    expect((await feed(admin)).threads).toEqual([]);
  });

  it('avisa a quien mencionan, sin confundirla con un nombre más largo', async () => {
    await createReviewer('Ana María');
    await comment(claude, 'oye @Ana María, mira');
    expect((await feed()).threads).toEqual([]);
    await comment(claude, 'oye @Ana, mira');
    expect((await feed()).unread).toBe(1);
  });

  it.each([
    ['lo creó', 'UPDATE documents SET created_by = ?'],
    [
      'es editora',
      "INSERT INTO document_editors (document_id, kind, ref_id) VALUES ('principios', 'person', ?)",
    ],
  ])('avisa de todos los hilos a quien %s', async (_, sql) => {
    await comment(claude, 'entre otros');
    await env.DB.prepare(sql).bind(anaId).run();
    expect((await feed()).unread).toBe(1);
  });
});

describe('cambios en documentos', () => {
  const publish = (actorId: string, version: string) =>
    env.DB.prepare(
      `INSERT INTO audit_events (id, entity_kind, entity_id, actor_id, at, field, from_value, to_value)
       VALUES (?, 'document', 'principios', ?, ?, 'published', '1', ?)`,
    )
      .bind(crypto.randomUUID(), actorId, version, version)
      .run();
  const seen = (seq: number) =>
    authed(ana, '/documents/principios/changes/read', {
      method: 'PUT',
      body: JSON.stringify({ seq }),
    });
  let otherId: string;

  beforeEach(async () => {
    otherId = (await createReviewer('Luis')).id;
  });

  it('avisa la última publicación a quien comentó, y no a quien no tiene que ver', async () => {
    await publish(otherId, '2');
    expect((await feed()).changes).toEqual([]);

    await comment(ana, 'una duda');
    await publish(otherId, '3');
    const mine = await feed();
    expect(mine.changes.map((c) => [c.version, c.actorName, c.unread])).toEqual(
      [['3', 'Luis', true]],
    );
    expect(mine.unread).toBe(1);
  });

  it('no avisa lo que una misma publicó', async () => {
    await env.DB.prepare('UPDATE documents SET created_by = ?')
      .bind(anaId)
      .run();
    await publish(anaId, '2');
    expect((await feed()).changes).toEqual([]);
  });

  it('vista una publicación, solo la siguiente es nueva; «marcar todo» también las da por vistas', async () => {
    await env.DB.prepare('UPDATE documents SET created_by = ?')
      .bind(anaId)
      .run();
    await publish(otherId, '2');
    const [first] = (await feed()).changes;
    expect((await seen(first?.seq ?? 0)).status).toBe(204);
    expect((await feed()).unread).toBe(0);

    await publish(otherId, '3');
    expect((await feed()).unread).toBe(1);
    await authed(ana, '/notifications/read-all', { method: 'POST' });
    expect((await feed()).unread).toBe(0);
  });
});
