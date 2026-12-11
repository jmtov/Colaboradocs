import { env } from 'cloudflare:test';
import type {
  CatalogLabel,
  DocumentAccess,
  DocumentContent,
  DraftListItem,
  LabelRole,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

function sample(id: string, html = '<p>x</p>'): DocumentContent {
  return {
    id,
    title: `Documento ${id}`,
    version: '0.1',
    updated: '2026-12-11',
    sources: [],
    sections: [{ id: 'a', num: '1', title: 'A', status: 'borrador', html }],
  };
}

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
const saveDraft = (
  token: string,
  id: string,
  revision: number,
  html?: string,
) =>
  send(token, 'PUT', `/admin/documents/${id}/draft`, {
    content: sample(id, html),
    expectedRevision: revision,
  });
const publish = (token: string, id: string, revision = 1) =>
  send(token, 'POST', `/admin/documents/${id}/publish`, {
    expectedRevision: revision,
  });
const setEditors = (
  token: string,
  id: string,
  personIds: string[],
  labelIds: string[] = [],
) =>
  send(token, 'PUT', `/admin/documents/${id}/editors`, { personIds, labelIds });
const access = async (token: string, id: string) =>
  (await (
    await authed(token, `/documents/${id}/access`)
  ).json()) as DocumentAccess;
const audit = async (id: string, field: string) =>
  (
    await env.DB.prepare(
      'SELECT actor_id, from_value, to_value FROM audit_events WHERE entity_id = ? AND field = ? ORDER BY rowid',
    )
      .bind(id, field)
      .all<{
        actor_id: string;
        from_value: string | null;
        to_value: string | null;
      }>()
  ).results;

let admin: TestReviewer;
let ana: TestReviewer;
let luis: TestReviewer;
let marta: TestReviewer;
let adminToken: string;
let anaToken: string;
let luisToken: string;
let martaToken: string;
let eje: CatalogLabel;

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  luis = await createReviewer('Luis');
  marta = await createReviewer('Marta');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
  martaToken = await tokenFor(marta);
  eje = (await (
    await send(adminToken, 'POST', '/admin/labels', { name: 'Eje' })
  ).json()) as CatalogLabel;
  const role = (await (
    await send(adminToken, 'POST', '/admin/label-roles', {
      name: 'Líder',
      permissions: ['label:content'],
    })
  ).json()) as LabelRole;
  // Luis figura en el eje con un rol que no gestiona documentos.
  const support = (await (
    await send(adminToken, 'POST', '/admin/label-roles', {
      name: 'Apoyo',
      permissions: ['label:edit'],
    })
  ).json()) as LabelRole;
  await send(adminToken, 'PUT', `/labels/${eje.id}/assignments`, {
    assignments: [
      { roleId: role.id, personId: ana.id },
      { roleId: role.id, personId: marta.id },
      { roleId: support.id, personId: luis.id },
    ],
  });
  // Ana crea y publica «plan», sin etiquetas.
  await saveDraft(anaToken, 'plan', 0);
  expect((await publish(anaToken, 'plan')).status).toBe(201);
});

describe('quién puede editar un documento publicado', () => {
  it('por omisión, solo quien lo creó (y los admins)', async () => {
    expect((await saveDraft(anaToken, 'plan', 0, '<p>y</p>')).status).toBe(200);
    expect((await saveDraft(luisToken, 'plan', 0)).status).toBe(403);
    expect((await access(luisToken, 'plan')).canEdit).toBe(false);
    expect((await access(anaToken, 'plan')).canEdit).toBe(true);
    expect((await access(adminToken, 'plan')).canEdit).toBe(true);
  });

  it('quien lo creó añade a una persona: edita, publica sin forzar y queda en el historial', async () => {
    expect((await setEditors(anaToken, 'plan', [luis.id])).status).toBe(204);
    expect((await saveDraft(luisToken, 'plan', 0, '<p>luis</p>')).status).toBe(
      200,
    );
    expect((await publish(luisToken, 'plan')).status).toBe(200);
    const forced = await send(
      luisToken,
      'POST',
      '/admin/documents/plan/publish',
      {
        expectedRevision: 1,
        force: true,
      },
    );
    expect(forced.status).toBe(403);
    expect(await audit('plan', 'editors')).toEqual([
      { actor_id: ana.id, from_value: null, to_value: 'Personas: Luis' },
    ]);
    const published = await audit('plan', 'published');
    expect(published.at(-1)?.actor_id).toBe(luis.id);
  });

  it('por etiqueta: edita quien tiene `label:content` en ella, no quien no', async () => {
    await setEditors(anaToken, 'plan', [], [eje.id]);
    expect((await saveDraft(martaToken, 'plan', 0)).status).toBe(200);
    expect((await saveDraft(luisToken, 'plan', 0)).status).toBe(403);
  });

  it('quien edita ve en «borradores» los de los documentos que puede editar, y nadie más', async () => {
    await setEditors(anaToken, 'plan', [luis.id]);
    await saveDraft(anaToken, 'plan', 0);
    const list = async (token: string) =>
      (
        (await (await authed(token, '/admin/drafts')).json()) as DraftListItem[]
      ).map((item) => item.id);
    expect(await list(luisToken)).toEqual(['plan']);
    expect(await list(martaToken)).toEqual([]);
  });

  it('solo quien lo creó o un admin cambia la lista', async () => {
    expect((await setEditors(luisToken, 'plan', [luis.id])).status).toBe(403);
    await setEditors(anaToken, 'plan', [luis.id]);
    // Un editor no se la pasa a otros.
    expect(
      (await setEditors(luisToken, 'plan', [luis.id, marta.id])).status,
    ).toBe(403);
    expect((await setEditors(adminToken, 'plan', [marta.id])).status).toBe(204);
    expect((await access(anaToken, 'plan')).canManage).toBe(true);
    expect((await access(luisToken, 'plan')).canManage).toBe(false);
  });

  it('un documento nuevo con etiquetas deja esas etiquetas como editoras', async () => {
    await send(anaToken, 'PUT', '/admin/documents/otro/draft', {
      content: sample('otro'),
      expectedRevision: 0,
      labelIds: [eje.id],
    });
    await publish(anaToken, 'otro');
    expect((await access(anaToken, 'otro')).editors.labelIds).toEqual([eje.id]);
    expect((await saveDraft(martaToken, 'otro', 0)).status).toBe(200);
  });

  it('el acceso dice quién y cuándo creó y quién publicó el último cambio', async () => {
    const before = await access(anaToken, 'plan');
    expect(before.createdBy).toEqual({ id: ana.id, name: 'Ana' });
    expect(before.createdAt).toEqual(expect.any(String));
    expect(before.updatedBy).toBeNull();
    await setEditors(anaToken, 'plan', [luis.id]);
    await saveDraft(luisToken, 'plan', 0, '<p>luis</p>');
    await publish(luisToken, 'plan');
    const after = await access(anaToken, 'plan');
    expect(after.createdBy?.name).toBe('Ana');
    expect(after.updatedBy).toEqual({ id: luis.id, name: 'Luis' });
    expect(after.updatedAt).toEqual(expect.any(String));
  });

  it('rechaza personas o etiquetas que no existen, y un documento que no existe', async () => {
    expect((await setEditors(anaToken, 'plan', ['nadie'])).status).toBe(400);
    expect((await setEditors(anaToken, 'plan', [], ['nada'])).status).toBe(400);
    expect((await setEditors(adminToken, 'no-hay', [])).status).toBe(404);
  });

  it('quitar a alguien le quita la edición y el cambio queda registrado con el antes', async () => {
    await setEditors(anaToken, 'plan', [luis.id]);
    await setEditors(anaToken, 'plan', []);
    expect((await saveDraft(luisToken, 'plan', 0)).status).toBe(403);
    const events = await audit('plan', 'editors');
    expect(events.at(-1)).toMatchObject({
      from_value: 'Personas: Luis',
      to_value: null,
    });
  });
});
