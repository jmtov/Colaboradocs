import { env } from 'cloudflare:test';
import type { Deck } from '@colaboradocs/deck-core';
import type { CreatedShareLink, ShareLink } from '@colaboradocs/review-core';
import { neutralTheme } from '@colaboradocs/themes';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  expectFullTimestamps,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

const WOFF2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 1, 2, 3]);

const deck = (id = 'charla'): Deck => ({
  version: 1,
  id,
  title: 'Charla',
  lang: 'es',
  theme: 'neutral',
  slides: [{ kind: 'content', body: [], notes: 'Decir esto en voz baja' }],
});

let admin: TestReviewer;
let adminToken: string;
let memberToken: string;
let editor: TestReviewer;
let editorToken: string;
let agent: TestReviewer;
let agentToken: string;

const send = (
  token: string,
  method: string,
  path: string,
  body?: BodyInit,
  headers?: Record<string, string>,
) => authed(token, path, { method, body, headers });

const create = (token: string, id = 'charla', body: object = {}) =>
  send(token, 'POST', `/shares/deck/${id}`, JSON.stringify(body));

async function newLink(token = adminToken, id = 'charla', days?: number) {
  const response = await create(token, id, days ? { days } : {});
  expect(response.status).toBe(201);
  return (await response.json()) as CreatedShareLink;
}

const open = (token: string, path = '') => api(`/public/share/${token}${path}`);

async function history(entityId = 'charla') {
  const { results } = await env.DB.prepare(
    "SELECT actor_id, field, from_value, to_value FROM audit_events WHERE entity_kind = 'deck' AND entity_id = ? AND field LIKE 'share_%' ORDER BY rowid",
  )
    .bind(entityId)
    .all<{
      actor_id: string;
      field: string;
      from_value: string | null;
      to_value: string | null;
    }>();
  return results;
}

afterEach(expectFullTimestamps);

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  adminToken = await tokenFor(admin);
  memberToken = await tokenFor(await createReviewer('Persona'));
  editor = await createReviewer('Editora');
  editorToken = await tokenFor(editor);
  agent = await createReviewer('Agente', { isAgent: true });
  agentToken = await tokenFor(agent);
  await send(
    adminToken,
    'PUT',
    '/admin/themes/neutral',
    JSON.stringify(neutralTheme),
  );
  await send(
    adminToken,
    'PUT',
    '/admin/themes/neutral/files/geist-400.woff2',
    WOFF2,
    { 'Content-Type': 'font/woff2' },
  );
  await send(adminToken, 'PUT', '/admin/decks/charla', JSON.stringify(deck()));
  await send(
    adminToken,
    'PUT',
    '/admin/decks/charla/files/img/foto.png',
    WOFF2,
    {
      'Content-Type': 'image/png',
    },
  );
  await send(
    adminToken,
    'PUT',
    '/admin/decks/charla/editors',
    JSON.stringify({
      personIds: [editor.id],
      labelIds: [],
    }),
  );
  // La API no deja poner a un agente como editor; si aun así lo fuera, tampoco comparte hacia afuera.
  await env.DB.prepare(
    "INSERT INTO resource_editors (resource_type, resource_id, kind, ref_id) VALUES ('deck', 'charla', 'person', ?)",
  )
    .bind(agent.id)
    .run();
});

describe('crear, listar y anular', () => {
  it('quien edita la presentación crea el enlace; el token solo sale al crearlo', async () => {
    const { id, token, expiresAt } = await newLink(editorToken);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const days = (Date.parse(expiresAt) - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(30);
    const list = (await (
      await send(editorToken, 'GET', '/shares/deck/charla')
    ).json()) as ShareLink[];
    expect(list).toEqual([
      expect.objectContaining({ id, createdByName: 'Editora' }),
    ]);
    expect(JSON.stringify(list)).not.toContain(token);
    const stored = await env.DB.prepare(
      'SELECT token_hash FROM share_links',
    ).first<{
      token_hash: string;
    }>();
    expect(stored?.token_hash).not.toContain(token);
  });

  it('la duración es una de las permitidas', async () => {
    const { expiresAt } = await newLink(adminToken, 'charla', 7);
    expect(Math.round((Date.parse(expiresAt) - Date.now()) / 86_400_000)).toBe(
      7,
    );
    expect((await create(adminToken, 'charla', { days: 365 })).status).toBe(
      400,
    );
    expect((await create(adminToken, 'charla', { days: '30' })).status).toBe(
      400,
    );
  });

  it('la lista no muestra los enlaces anulados ni los vencidos', async () => {
    const revoked = await newLink();
    const expired = await newLink();
    await newLink();
    await send(adminToken, 'DELETE', `/shares/deck/charla/${revoked.id}`);
    await env.DB.prepare('UPDATE share_links SET expires_at = ? WHERE id = ?')
      .bind('2020-01-01T00:00:00.000Z', expired.id)
      .run();
    const list = (await (
      await send(adminToken, 'GET', '/shares/deck/charla')
    ).json()) as ShareLink[];
    expect(list).toHaveLength(1);
  });

  it('quien no edita, el agente y quien no tiene sesión no pueden', async () => {
    expect((await create(memberToken)).status).toBe(403);
    expect((await create(agentToken)).status).toBe(403);
    expect((await send(memberToken, 'GET', '/shares/deck/charla')).status).toBe(
      403,
    );
    expect((await api('/shares/deck/charla', { method: 'POST' })).status).toBe(
      401,
    );
  });

  it('no hay enlace de lo que no existe, está archivado o es de un tipo desconocido', async () => {
    expect((await create(adminToken, 'nada')).status).toBe(404);
    expect(
      (await send(adminToken, 'POST', '/shares/documento/x', '{}')).status,
    ).toBe(404);
    await send(adminToken, 'DELETE', '/admin/decks/charla');
    expect((await create(adminToken)).status).toBe(404);
  });

  it('anular corta el enlace al instante y deja rastro de quién', async () => {
    const link = await newLink();
    expect((await open(link.token)).status).toBe(200);
    expect(
      (await send(editorToken, 'DELETE', `/shares/deck/charla/${link.id}`))
        .status,
    ).toBe(204);
    expect((await open(link.token)).status).toBe(404);
    expect((await open(link.token, '/files/deck/img/foto.png')).status).toBe(
      404,
    );
    expect(
      (await send(editorToken, 'DELETE', `/shares/deck/charla/${link.id}`))
        .status,
    ).toBe(404);
    const rows = await history();
    expect(rows.map((row) => [row.actor_id, row.field])).toEqual([
      [admin.id, 'share_created'],
      [editor.id, 'share_revoked'],
    ]);
    expect(rows[1]?.from_value).toBe(link.id);
  });

  it('un enlace de otra presentación no se anula desde esta', async () => {
    await send(
      adminToken,
      'PUT',
      '/admin/decks/otra',
      JSON.stringify(deck('otra')),
    );
    const link = await newLink(adminToken, 'otra');
    expect(
      (await send(adminToken, 'DELETE', `/shares/deck/charla/${link.id}`))
        .status,
    ).toBe(404);
    expect((await open(link.token)).status).toBe(200);
  });
});

describe('abrir el enlace sin sesión', () => {
  it('muestra la versión publicada sin notas, comentarios ni quién la editó', async () => {
    const { token } = await newLink();
    const response = await open(token);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    const body = (await response.json()) as {
      kind: string;
      content: { deck: Deck; theme: { id: string }; files: string[] } & Record<
        string,
        unknown
      >;
    };
    expect(body.kind).toBe('deck');
    expect(body.content.theme.id).toBe('neutral');
    expect(body.content.files).toEqual(['img/foto.png']);
    expect(Object.keys(body.content).sort()).toEqual([
      'deck',
      'files',
      'theme',
    ]);
    expect(JSON.stringify(body)).not.toContain('voz baja');
    expect(JSON.stringify(body)).not.toContain('notes');
  });

  it('si se vuelve a publicar, el enlace muestra lo nuevo', async () => {
    const { token } = await newLink();
    await send(
      adminToken,
      'PUT',
      '/admin/decks/charla',
      JSON.stringify({ ...deck(), title: 'Charla nueva' }),
    );
    const body = (await (await open(token)).json()) as {
      content: { deck: Deck };
    };
    expect(body.content.deck.title).toBe('Charla nueva');
  });

  it('vencido, archivado o con un token inventado da 404 igual', async () => {
    const link = await newLink();
    await env.DB.prepare('UPDATE share_links SET expires_at = ?')
      .bind('2020-01-01T00:00:00.000Z')
      .run();
    const expired = await open(link.token);
    expect(expired.status).toBe(404);
    expect(expired.headers.get('Cache-Control')).toBe('no-store');
    const fresh = await newLink();
    await send(adminToken, 'DELETE', '/admin/decks/charla');
    expect((await open(fresh.token)).status).toBe(404);
    expect((await open('x'.repeat(43))).status).toBe(404);
    expect((await open('corto')).status).toBe(404);
    expect(await (await open('corto')).json()).toEqual(await expired.json());
  });

  it('sirve los archivos del deck y las fuentes de su tema, y nada más', async () => {
    const { token } = await newLink();
    const photo = await open(token, '/files/deck/img/foto.png');
    expect(photo.status).toBe(200);
    expect(photo.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await photo.arrayBuffer())).toEqual(WOFF2);
    expect((await open(token, '/files/theme/geist-400.woff2')).status).toBe(
      200,
    );
    for (const path of [
      '/files/deck/falta.png',
      '/files/theme/otra.woff2',
      '/files/theme/a/b.woff2',
      '/files/deck/..%2Fsecreto',
      '/files/deck/%2e%2e/%2e%2e/x',
      '/files/otro/img/foto.png',
      '/files/',
    ]) {
      expect((await open(token, path)).status, path).toBe(404);
    }
  });

  it('las fuentes de otro tema no salen por este enlace', async () => {
    await send(
      adminToken,
      'PUT',
      '/admin/themes/otro',
      JSON.stringify({ ...neutralTheme, id: 'otro' }),
    );
    await send(
      adminToken,
      'PUT',
      '/admin/themes/otro/files/secreta.woff2',
      WOFF2,
      {
        'Content-Type': 'font/woff2',
      },
    );
    const { token } = await newLink();
    expect((await open(token, '/files/theme/secreta.woff2')).status).toBe(404);
  });

  it('el token de una presentación no abre los archivos de otra', async () => {
    await send(
      adminToken,
      'PUT',
      '/admin/decks/otra',
      JSON.stringify(deck('otra')),
    );
    await send(
      adminToken,
      'PUT',
      '/admin/decks/otra/files/img/privada.png',
      WOFF2,
      {
        'Content-Type': 'image/png',
      },
    );
    const { token } = await newLink();
    expect((await open(token, '/files/deck/img/privada.png')).status).toBe(404);
  });
});
