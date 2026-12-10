import { env } from 'cloudflare:test';
import type { DocumentContent, DraftListItem } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

function sample(id: string, html = '<p>Hola</p>'): DocumentContent {
  return {
    id,
    title: `Documento ${id}`,
    version: '0.1',
    updated: '2026-12-10',
    sources: [],
    sections: [
      { id: 'intro', num: '1', title: 'Intro', status: 'borrador', html },
    ],
  };
}

const save = (
  token: string,
  id: string,
  expectedRevision: number,
  html?: string,
) =>
  authed(token, `/admin/documents/${id}/draft`, {
    method: 'PUT',
    body: JSON.stringify({ content: sample(id, html), expectedRevision }),
  });
const publish = (token: string, id: string, body: object) =>
  authed(token, `/admin/documents/${id}/publish`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
const drafts = async (token: string) =>
  (await (await authed(token, '/admin/drafts')).json()) as DraftListItem[];
const events = async (id: string) =>
  (
    await env.DB.prepare(
      "SELECT actor_id, field, from_value, to_value FROM audit_events WHERE entity_kind = 'document' AND entity_id = ? ORDER BY rowid",
    )
      .bind(id)
      .all<{ actor_id: string; field: string }>()
  ).results;

let admin: TestReviewer;
let ana: TestReviewer;
let luis: TestReviewer;
let adminToken: string;
let anaToken: string;
let luisToken: string;

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  luis = await createReviewer('Luis');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
});

describe('crear documentos (una persona común)', () => {
  it('empieza un borrador propio, lo guarda de nuevo y lo ve en su lista', async () => {
    expect((await save(anaToken, 'nota', 0)).status).toBe(200);
    expect((await save(anaToken, 'nota', 1, '<p>Más</p>')).status).toBe(200);
    expect((await authed(anaToken, '/admin/documents/nota/draft')).status).toBe(
      200,
    );
    const mine = await drafts(anaToken);
    expect(mine.map((d) => [d.id, d.isNew, d.author?.name])).toEqual([
      ['nota', true, 'Ana'],
    ]);
  });

  it('no ve ni toca los borradores de otra persona; un admin ve todos', async () => {
    await save(anaToken, 'nota', 0);
    expect(
      (await authed(luisToken, '/admin/documents/nota/draft')).status,
    ).toBe(404);
    expect((await save(luisToken, 'nota', 1)).status).toBe(403);
    expect((await save(luisToken, 'nota', 0)).status).toBe(409);
    expect(
      (
        await authed(luisToken, '/admin/documents/nota/draft', {
          method: 'DELETE',
        })
      ).status,
    ).toBe(404);
    expect(await drafts(luisToken)).toEqual([]);
    expect((await drafts(adminToken)).map((d) => d.id)).toEqual(['nota']);
  });

  it('descarta su propio borrador', async () => {
    await save(anaToken, 'nota', 0);
    const gone = await authed(anaToken, '/admin/documents/nota/draft', {
      method: 'DELETE',
    });
    expect(gone.status).toBe(204);
    expect(await drafts(anaToken)).toEqual([]);
  });

  it('no empieza un borrador con el id de un documento que ya existe (publicado ni archivado)', async () => {
    await authed(adminToken, '/admin/documents/viejo', {
      method: 'PUT',
      body: JSON.stringify(sample('viejo')),
    });
    expect((await save(anaToken, 'viejo', 0)).status).toBe(403);
    await authed(adminToken, '/admin/documents/viejo', { method: 'DELETE' });
    expect((await save(anaToken, 'viejo', 0)).status).toBe(403);
    // Un admin sí puede abrir un borrador de uno publicado (para reemplazarlo).
    expect((await save(adminToken, 'viejo', 0)).status).toBe(200);
  });

  it('publica su documento nuevo; queda en el historial y su borrador desaparece', async () => {
    await save(anaToken, 'nota', 0);
    const response = await publish(anaToken, 'nota', { expectedRevision: 1 });
    expect(response.status).toBe(201);
    expect((await authed(anaToken, '/documents/nota/content')).status).toBe(
      200,
    );
    expect(await drafts(anaToken)).toEqual([]);
    expect((await events('nota')).map((e) => [e.field, e.actor_id])).toEqual([
      ['created', ana.id],
    ]);
  });

  it('no publica con force, ni el borrador de otra persona, ni uno cuyo id ya lo tomó otro documento', async () => {
    await save(anaToken, 'nota', 0);
    expect(
      (await publish(anaToken, 'nota', { expectedRevision: 1, force: true }))
        .status,
    ).toBe(403);
    expect(
      (await publish(luisToken, 'nota', { expectedRevision: 1 })).status,
    ).toBe(403);
    // Mientras Ana tenía su borrador, un admin publicó otro documento con ese id.
    await authed(adminToken, '/admin/documents/nota', {
      method: 'PUT',
      body: JSON.stringify(sample('nota', '<p>Admin</p>')),
    });
    expect(
      (await publish(anaToken, 'nota', { expectedRevision: 1 })).status,
    ).toBe(403);
  });

  it('si un admin tocó su borrador después, ya no lo publica ella', async () => {
    await save(anaToken, 'nota', 0);
    await save(adminToken, 'nota', 1, '<p>Corregido</p>');
    expect(
      (await publish(anaToken, 'nota', { expectedRevision: 2 })).status,
    ).toBe(403);
    expect(
      (await publish(adminToken, 'nota', { expectedRevision: 2 })).status,
    ).toBe(201);
  });

  it('no reemplaza, archiva ni etiqueta documentos, ni toca presentaciones', async () => {
    await save(anaToken, 'nota', 0);
    await publish(anaToken, 'nota', { expectedRevision: 1 });
    for (const [method, path] of [
      ['PUT', '/admin/documents/nota'],
      ['DELETE', '/admin/documents/nota'],
      ['PUT', '/admin/documents/nota/labels'],
      ['PUT', '/admin/decks/d/draft'],
      ['GET', '/admin/reviewers'],
    ] as const) {
      expect(
        (
          await authed(anaToken, path, {
            method,
            body: method === 'GET' ? undefined : '{}',
          })
        ).status,
        `${method} ${path}`,
      ).toBe(403);
    }
  });

  it('un admin que reemplaza o archiva deja su rastro', async () => {
    await save(anaToken, 'nota', 0);
    await publish(anaToken, 'nota', { expectedRevision: 1 });
    await authed(adminToken, '/admin/documents/nota', {
      method: 'PUT',
      body: JSON.stringify({ ...sample('nota', '<p>v2</p>'), version: '0.2' }),
    });
    await authed(adminToken, '/admin/documents/nota', { method: 'DELETE' });
    expect((await events('nota')).map((e) => e.field)).toEqual([
      'created',
      'published',
      'archived',
    ]);
  });
});
