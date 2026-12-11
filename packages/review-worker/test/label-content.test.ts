import { env } from 'cloudflare:test';
import type {
  CatalogLabel,
  DocumentContent,
  LabelDetail,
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

function sample(id: string): DocumentContent {
  return {
    id,
    title: `Documento ${id}`,
    version: '0.1',
    updated: '2026-12-11',
    sources: [],
    sections: [
      { id: 'a', num: '1', title: 'A', status: 'borrador', html: '<p>x</p>' },
    ],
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
const draft = (token: string, id: string, labelIds?: string[]) =>
  send(token, 'PUT', `/admin/documents/${id}/draft`, {
    content: sample(id),
    expectedRevision: 0,
    ...(labelIds ? { labelIds } : {}),
  });
const publish = (token: string, id: string) =>
  send(token, 'POST', `/admin/documents/${id}/publish`, {
    expectedRevision: 1,
  });
const labelsOf = async (id: string) =>
  (
    await env.DB.prepare(
      "SELECT label_id FROM item_labels WHERE kind = 'document' AND item_id = ?",
    )
      .bind(id)
      .all<{ label_id: string }>()
  ).results.map((row) => row.label_id);

let adminToken: string;
let anaToken: string;
let luisToken: string;
let ana: TestReviewer;
let eje: CatalogLabel;
let otro: CatalogLabel;

async function createLabel(name: string) {
  return (await (
    await send(adminToken, 'POST', '/admin/labels', { name })
  ).json()) as CatalogLabel;
}

beforeEach(async () => {
  await resetDatabase();
  const admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  const luis = await createReviewer('Luis');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
  eje = await createLabel('Eje');
  otro = await createLabel('Otro');
  const role = (await (
    await send(adminToken, 'POST', '/admin/label-roles', {
      name: 'Líder',
      permissions: ['label:content'],
    })
  ).json()) as LabelRole;
  await send(adminToken, 'PUT', `/labels/${eje.id}/assignments`, {
    assignments: [{ roleId: role.id, personId: ana.id }],
  });
});

describe('crear documentos con la etiqueta (label:content)', () => {
  it('quien tiene el permiso crea el borrador con la etiqueta y, al publicar, el documento la lleva', async () => {
    expect((await draft(anaToken, 'nuevo', [eje.id])).status).toBe(200);
    expect((await publish(anaToken, 'nuevo')).status).toBe(201);
    expect(await labelsOf('nuevo')).toEqual([eje.id]);
    const audit = await env.DB.prepare(
      "SELECT actor_id, to_value FROM audit_events WHERE entity_id = 'nuevo' AND field = 'labels'",
    ).first<{ actor_id: string; to_value: string }>();
    expect(audit).toEqual({ actor_id: ana.id, to_value: eje.id });
  });

  it('no puede poner una etiqueta donde no tiene el permiso, ni quien no lo tiene en ninguna', async () => {
    expect((await draft(anaToken, 'x', [otro.id])).status).toBe(403);
    expect((await draft(anaToken, 'y', [eje.id, otro.id])).status).toBe(403);
    expect((await draft(luisToken, 'z', [eje.id])).status).toBe(403);
    expect((await draft(luisToken, 'w')).status).toBe(200);
  });

  it('si le quitan el rol antes de publicar, no se publica con la etiqueta', async () => {
    await draft(anaToken, 'tarde', [eje.id]);
    await env.DB.prepare('DELETE FROM label_assignments').run();
    expect((await publish(anaToken, 'tarde')).status).toBe(403);
    expect(await labelsOf('tarde')).toEqual([]);
  });

  it('una etiqueta que no existe se rechaza', async () => {
    expect((await draft(anaToken, 'q', ['no-existe'])).status).toBe(400);
  });

  it('un admin etiqueta el borrador de un documento nuevo con cualquiera', async () => {
    await draft(adminToken, 'adm', [otro.id]);
    await publish(adminToken, 'adm');
    expect(await labelsOf('adm')).toEqual([otro.id]);
  });

  it('el detalle de la etiqueta dice quién puede crear en ella', async () => {
    const detail = async (token: string) =>
      (await (await authed(token, `/labels/${eje.id}`)).json()) as LabelDetail;
    expect((await detail(anaToken)).canManageContent).toBe(true);
    expect((await detail(luisToken)).canManageContent).toBe(false);
  });
});
