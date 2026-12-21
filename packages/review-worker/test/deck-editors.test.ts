import { env } from 'cloudflare:test';
import type { Deck, DeckBundle } from '@colaboradocs/deck-core';
import type { ResourceAccess } from '@colaboradocs/review-core';
import { neutralTheme } from '@colaboradocs/themes';
import { beforeEach, describe, expect, it } from 'vitest';
import { authed, createReviewer, resetDatabase, tokenFor } from './helpers';

const AT = '2026-12-01T00:00:00Z';
const deck = (id = 'charla', title = 'Charla'): Deck => ({
  version: 1,
  id,
  title,
  lang: 'es',
  theme: 'neutral',
  slides: [{ kind: 'content', body: [] }],
});

let admin: string;
let ana: string;
let luis: string;
let anaId: string;

const send = (token: string, method: string, path: string, body?: unknown) =>
  authed(token, path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const putDraft = (token: string, expectedRevision: number, id = 'charla') =>
  send(token, 'PUT', `/admin/decks/${id}/draft`, {
    content: deck(id, 'Borrador'),
    expectedRevision,
  });
const publish = (token: string, expectedRevision: number, id = 'charla') =>
  send(token, 'POST', `/admin/decks/${id}/publish`, { expectedRevision });
const setEditors = (token: string, personIds: string[], id = 'charla') =>
  send(token, 'PUT', `/admin/decks/${id}/editors`, {
    personIds,
    labelIds: [],
  });
const access = async (token: string, id = 'charla') =>
  (await (await authed(token, `/decks/${id}/access`)).json()) as ResourceAccess;

/** Ana gestiona los documentos de la etiqueta «eje». */
async function giveLabelContent() {
  await env.DB.batch(
    [
      `INSERT INTO labels (id, name, created_at) VALUES ('eje', 'Eje', '${AT}')`,
      `INSERT INTO labels (id, name, created_at) VALUES ('otro-eje', 'Otro', '${AT}')`,
      `INSERT INTO label_roles (id, name, created_at) VALUES ('r', 'Responsable', '${AT}')`,
      "INSERT INTO label_role_permissions (role_id, permission) VALUES ('r', 'label:content')",
      `INSERT INTO label_assignments (label_id, role_id, person_id) VALUES ('eje', 'r', '${anaId}')`,
    ].map((sql) => env.DB.prepare(sql)),
  );
}

beforeEach(async () => {
  await resetDatabase();
  admin = await tokenFor(await createReviewer('Admin', { isAdmin: true }));
  ana = await tokenFor(await createReviewer('Ana'));
  luis = await tokenFor(await createReviewer('Luis'));
  anaId = (
    await env.DB.prepare("SELECT id FROM reviewers WHERE name = 'Ana'").first<{
      id: string;
    }>()
  )?.id as string;
  await send(admin, 'PUT', '/admin/themes/neutral', neutralTheme);
  await send(admin, 'PUT', '/admin/decks/charla', deck());
});

describe('editores de una presentación', () => {
  it('quien no edita solo lee: ni borrador, ni publicar, ni descartar, ni editores', async () => {
    await putDraft(admin, 0);
    expect((await authed(ana, '/decks/charla')).status).toBe(200);
    expect((await authed(ana, '/admin/decks/charla/draft')).status).toBe(404);
    expect((await putDraft(ana, 1)).status).toBe(403);
    expect((await publish(ana, 1)).status).toBe(403);
    expect(
      (await send(ana, 'DELETE', '/admin/decks/charla/draft')).status,
    ).toBe(404);
    expect((await setEditors(ana, [anaId])).status).toBe(403);
    expect((await access(ana)).canEdit).toBe(false);
  });

  it('una persona elegida guarda y publica, pero no cambia la lista ni archiva', async () => {
    expect((await setEditors(admin, [anaId])).status).toBe(204);
    expect(await access(ana)).toMatchObject({
      canEdit: true,
      canManage: false,
    });
    expect((await putDraft(ana, 0)).status).toBe(200);
    expect((await publish(ana, 1)).status).toBe(204);
    expect((await access(ana)).updatedBy).toMatchObject({ name: 'Ana' });
    expect((await setEditors(ana, [])).status).toBe(403);
    expect((await send(ana, 'DELETE', '/admin/decks/charla')).status).toBe(403);
    expect((await send(ana, 'PUT', '/admin/decks/charla', deck())).status).toBe(
      403,
    );
    expect((await putDraft(luis, 0)).status).toBe(403);
  });
});

describe('borradores con revisión', () => {
  const revision = async () =>
    ((await (await authed(admin, '/decks/charla')).json()) as DeckBundle)
      .revision;

  it('guardar o publicar sobre un deck que cambió da conflicto', async () => {
    expect((await putDraft(admin, 0)).status).toBe(200);
    expect((await putDraft(admin, 0)).status).toBe(409);
    expect((await putDraft(admin, 1)).status).toBe(200);
    expect((await publish(admin, 1)).status).toBe(409);
  });

  it('quien abrió antes de que otra persona publicara no la pisa', async () => {
    const opened = await revision();
    await putDraft(admin, opened);
    await publish(admin, opened + 1);
    expect((await putDraft(admin, opened)).status).toBe(409);
    expect((await putDraft(admin, await revision())).status).toBe(200);
  });

  it('descartar cambia la revisión: lo que se abrió antes ya no guarda', async () => {
    await putDraft(admin, 0);
    await send(admin, 'DELETE', '/admin/decks/charla/draft');
    expect((await putDraft(admin, 1)).status).toBe(409);
    expect(await revision()).toBe(2);
    expect((await putDraft(admin, 2)).status).toBe(200);
  });
});

describe('crear desde una etiqueta', () => {
  const create = (token: string, id: string, query = '') =>
    send(token, 'PUT', `/admin/decks/${id}${query}`, deck(id));

  it('con «label:content» crea en su etiqueta, nace con ella y queda como editora', async () => {
    await giveLabelContent();
    expect((await create(ana, 'nueva', '?labelId=eje')).status).toBe(201);
    expect(await access(ana, 'nueva')).toMatchObject({
      canEdit: true,
      canManage: true,
      editors: { labelIds: ['eje'] },
    });
    const list = (await (await authed(ana, '/decks?label=eje')).json()) as {
      id: string;
    }[];
    expect(list.map((d) => d.id)).toEqual(['nueva']);
  });

  it('no crea sin etiqueta, en otra, sobre una que existe (ni archivada) ni sin el permiso', async () => {
    await giveLabelContent();
    expect((await create(ana, 'nueva')).status).toBe(403);
    expect((await create(ana, 'nueva', '?labelId=otro-eje')).status).toBe(403);
    expect((await create(ana, 'charla', '?labelId=eje')).status).toBe(403);
    await send(admin, 'DELETE', '/admin/decks/charla');
    expect((await create(ana, 'charla', '?labelId=eje')).status).toBe(403);
    expect((await create(luis, 'nueva', '?labelId=eje')).status).toBe(403);
  });
});
