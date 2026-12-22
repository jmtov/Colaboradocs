import { env } from 'cloudflare:test';
import type {
  DocumentContent,
  DocumentListItem,
  DocumentVersionItem,
  SpaceInfo,
} from '@colaboradocs/review-core';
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

function sample(
  id = 'mi-doc',
  extra: Partial<DocumentContent> = {},
): DocumentContent {
  return {
    id,
    title: `Documento ${id}`,
    version: '0.1',
    updated: '2026-11-10',
    sources: [],
    sections: [
      {
        id: 'intro',
        num: '1',
        title: 'Introducción',
        status: 'borrador',
        html: '<p>Hola</p>',
      },
    ],
    ...extra,
  };
}

const put = (
  token: string,
  document: object,
  id = (document as { id: string }).id,
) =>
  authed(token, `/admin/documents/${id}`, {
    method: 'PUT',
    body: JSON.stringify(document),
  });

let admin: TestReviewer;
let member: TestReviewer;
let adminToken: string;
let memberToken: string;

afterEach(expectFullTimestamps);

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', {
    isAdmin: true,
    municipality: 'Rionegro',
  });
  member = await createReviewer('Miembro', { municipality: 'La Ceja' });
  adminToken = await tokenFor(admin);
  memberToken = await tokenFor(member);
});

async function list(token: string) {
  const response = await authed(token, '/documents');
  expect(response.status).toBe(200);
  return (await response.json()) as DocumentListItem[];
}

describe('subir y leer documentos', () => {
  it('un admin crea un documento; todos con sesión lo ven y lo leen', async () => {
    const created = await put(
      adminToken,
      sample('uno', { description: 'Para probar' }),
    );
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ created: true });

    const items = await list(memberToken);
    expect(items).toEqual([
      {
        id: 'uno',
        title: 'Documento uno',
        description: 'Para probar',
        version: '0.1',
        updated: '2026-11-10',
        type: 'other',
        date: null,
        owner: null,
        attendees: null,
        openThreads: 0,
        comments: 0,
        approvals: 0,
        lastActivityAt: null,
        labels: [],
      },
    ]);
    const content = await authed(memberToken, '/documents/uno/content');
    expect(content.status).toBe(200);
    expect(((await content.json()) as DocumentContent).sections[0]?.html).toBe(
      '<p>Hola</p>',
    );
  });

  it('el contenido y la lista exigen sesión', async () => {
    await put(adminToken, sample('uno'));
    expect((await api('/documents')).status).toBe(401);
    expect((await api('/documents/uno/content')).status).toBe(401);
  });

  it('solo los admins suben o archivan', async () => {
    expect((await put(memberToken, sample('uno'))).status).toBe(403);
    expect(
      (await authed(memberToken, '/admin/documents/uno', { method: 'DELETE' }))
        .status,
    ).toBe(403);
    expect(await list(memberToken)).toEqual([]);
  });

  it('un documento que no existe da 404', async () => {
    expect((await authed(memberToken, '/documents/nada/content')).status).toBe(
      404,
    );
  });

  it('limpia el HTML antes de guardarlo', async () => {
    const dirty = sample('uno');
    (dirty.sections[0] as { html: string }).html =
      '<p onclick="x()">Hola</p><script>alert(1)</script>';
    await put(adminToken, dirty);
    const stored = (await (
      await authed(memberToken, '/documents/uno/content')
    ).json()) as DocumentContent;
    expect(stored.sections[0]?.html).toBe('<p>Hola</p>');
  });

  it('rechaza lo inválido explicando por qué, y no guarda nada', async () => {
    const bad = await put(adminToken, { ...sample('uno'), sections: [] });
    expect(bad.status).toBe(400);
    const body = (await bad.json()) as { error: string; details: string[] };
    expect(body.error).toBe('invalid_request');
    expect(body.details.join(' ')).toContain('sections');
    expect(await list(adminToken)).toEqual([]);
  });

  it('el id de la ruta tiene que coincidir con el del documento', async () => {
    const response = await put(adminToken, sample('uno'), 'otro');
    expect(response.status).toBe(400);
    expect(
      ((await response.json()) as { details: string[] }).details.join(' '),
    ).toContain('no coincide');
  });
});

describe('tipo de documento', () => {
  it('la lista trae tipo, responsable y participantes; sin tipo, «otro»', async () => {
    await put(adminToken, sample('ini', { type: 'initiative', owner: 'Ana' }));
    await put(
      adminToken,
      sample('acta', { type: 'minutes', attendees: 'Ana, Luis' }),
    );
    await put(adminToken, sample('libre'));
    const items = await list(memberToken);
    const byId = Object.fromEntries(items.map((item) => [item.id, item]));
    expect(byId.ini).toMatchObject({ type: 'initiative', owner: 'Ana' });
    expect(byId.acta).toMatchObject({
      type: 'minutes',
      attendees: 'Ana, Luis',
    });
    expect(byId.libre).toMatchObject({
      type: 'other',
      owner: null,
      attendees: null,
    });
  });

  it('la lista trae la fecha de elaboración; sin ella, null', async () => {
    await put(
      adminToken,
      sample('acta', { type: 'minutes', date: '2026-11-24' }),
    );
    await put(adminToken, sample('libre'));
    const byId = Object.fromEntries(
      (await list(memberToken)).map((item) => [item.id, item]),
    );
    expect(byId.acta?.date).toBe('2026-11-24');
    expect(byId.libre?.date).toBeNull();
    const bad = await put(adminToken, { ...sample('x'), date: '2026-02-31' });
    expect(bad.status).toBe(400);
  });

  it('lo guardado con los nombres en español (antes de la migración 0011) se lee con los nuevos', async () => {
    const legacy = JSON.stringify({
      ...sample('vieja'),
      tipo: 'acta',
      responsable: 'Ana',
      participantes: 'Ana, Luis',
    });
    const now = '2026-11-25T00:00:00.000Z';
    await env.DB.prepare(
      'INSERT INTO documents (id, title, version, updated, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind('vieja', 'Vieja', '0.1', '2026-11-10', legacy, now, now)
      .run();
    const listed = (await list(memberToken)).find((i) => i.id === 'vieja');
    expect(listed).toMatchObject({
      type: 'minutes',
      owner: 'Ana',
      attendees: 'Ana, Luis',
    });
    const content = await authed(memberToken, '/documents/vieja/content');
    expect(await content.json()).toMatchObject({
      type: 'minutes',
      owner: 'Ana',
      attendees: 'Ana, Luis',
    });
  });

  it('rechaza un tipo que no existe', async () => {
    const response = await put(adminToken, {
      ...sample('x'),
      type: 'memorando',
    });
    expect(response.status).toBe(400);
  });

  it('los archivados solo los ven admins, y no salen en la lista normal', async () => {
    await put(adminToken, sample('vivo'));
    await put(adminToken, sample('viejo'));
    await authed(adminToken, '/admin/documents/viejo', { method: 'DELETE' });
    expect((await list(memberToken)).map((item) => item.id)).toEqual(['vivo']);
    expect((await authed(memberToken, '/documents?archived=1')).status).toBe(
      403,
    );
    const archived = await authed(adminToken, '/documents?archived=1');
    expect(
      ((await archived.json()) as DocumentListItem[]).map((item) => item.id),
    ).toEqual(['viejo']);
  });
});

describe('reemplazar y archivar', () => {
  it('reemplazar actualiza el documento y guarda la versión anterior', async () => {
    await put(adminToken, sample('uno'));
    const second = sample('uno', { version: '0.2', title: 'Nuevo título' });
    (second.sections[0] as { html: string }).html = '<p>Cambiado</p>';
    const response = await put(adminToken, second);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ created: false });

    const [item] = await list(memberToken);
    expect(item).toMatchObject({ title: 'Nuevo título', version: '0.2' });
    const versions = await env.DB.prepare(
      'SELECT content, saved_by FROM document_versions WHERE document_id = ?',
    )
      .bind('uno')
      .all<{ content: string; saved_by: string }>();
    expect(versions.results).toHaveLength(1);
    expect(
      JSON.parse(versions.results[0]?.content ?? '{}').sections[0].html,
    ).toBe('<p>Hola</p>');
    expect(versions.results[0]?.saved_by).toBe(admin.id);
  });

  it('archivar oculta el documento, conserva los comentarios y volver a subirlo lo reactiva', async () => {
    await put(adminToken, sample('uno'));
    await authed(memberToken, '/documents/uno/comments', {
      method: 'POST',
      body: JSON.stringify({
        blockId: 'intro-1',
        parentId: null,
        text: 'Un comentario',
        blockExcerpt: 'x',
      }),
    });
    expect(
      (await authed(adminToken, '/admin/documents/uno', { method: 'DELETE' }))
        .status,
    ).toBe(204);
    expect(await list(memberToken)).toEqual([]);
    expect((await authed(memberToken, '/documents/uno/content')).status).toBe(
      404,
    );
    // archivar dos veces: ya no está visible
    expect(
      (await authed(adminToken, '/admin/documents/uno', { method: 'DELETE' }))
        .status,
    ).toBe(404);

    await put(adminToken, sample('uno'));
    const [item] = await list(memberToken);
    expect(item).toMatchObject({ id: 'uno', comments: 1, openThreads: 1 });
  });
});

describe('actividad en la lista', () => {
  it('cuenta hilos abiertos, comentarios, OK y la última actividad por documento', async () => {
    await put(adminToken, sample('a'));
    await put(adminToken, sample('b'));
    const comment = (document: string, body: object) =>
      authed(memberToken, `/documents/${document}/comments`, {
        method: 'POST',
        body: JSON.stringify({ blockExcerpt: 'x', parentId: null, ...body }),
      });
    const root = (await (
      await comment('a', { blockId: 'a-1', text: 'Uno' })
    ).json()) as { id: string };
    await comment('a', {
      blockId: 'a-1',
      text: 'Respuesta',
      parentId: root.id,
    });
    const second = (await (
      await comment('a', { blockId: 'a-2', text: 'Dos' })
    ).json()) as { id: string };
    await authed(memberToken, `/documents/a/approvals/a-1`, { method: 'PUT' });
    await authed(memberToken, `/documents/b/approvals/b-1`, { method: 'PUT' });
    await authed(memberToken, `/documents/a/comments/${second.id}/resolved`, {
      method: 'PUT',
      body: JSON.stringify({ resolved: true }),
    });

    const byId = Object.fromEntries(
      (await list(memberToken)).map((item) => [item.id, item]),
    );
    expect(byId.a).toMatchObject({ comments: 3, openThreads: 1, approvals: 1 });
    expect(byId.a?.lastActivityAt).toBeTruthy();
    expect(byId.b).toMatchObject({ comments: 0, openThreads: 0, approvals: 1 });
  });
});

describe('espacio', () => {
  it('es público, con un nombre por defecto', async () => {
    const response = await api('/space');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: 'Documentos' });
  });

  it('un admin lo cambia; los demás no', async () => {
    const space: SpaceInfo = {
      name: 'Mi equipo',
      description: 'Documentos en revisión',
      roleField: { label: 'Municipio', format: 'Representante {value}' },
    };
    const put = (token: string, body: object) =>
      authed(token, '/admin/space', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
    expect((await put(memberToken, space)).status).toBe(403);
    expect((await put(adminToken, space)).status).toBe(200);
    expect(await (await api('/space')).json()).toEqual(space);
    expect((await put(adminToken, { name: '' })).status).toBe(400);
    expect(
      (
        await put(adminToken, {
          name: 'X',
          roleField: { label: 'A', format: 'sin valor' },
        })
      ).status,
    ).toBe(400);
  });
});

describe('versiones de un documento', () => {
  const versions = async (token: string, id = 'uno') => {
    const response = await authed(token, `/documents/${id}/versions`);
    return { status: response.status, body: await response.json() };
  };

  it('con una sola versión, lista la actual y quién la subió', async () => {
    await put(adminToken, sample('uno'));
    const { status, body } = await versions(memberToken);
    expect(status).toBe(200);
    const items = body as DocumentVersionItem[];
    // La actual y, al final, cuándo se creó.
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      version: '0.1',
      current: true,
      by: { name: 'Admin', municipality: 'Rionegro' },
      byId: expect.any(String),
    });
    expect(items[1]).toMatchObject({
      created: true,
      current: false,
      by: { name: 'Admin' },
      byId: items[0]?.byId,
    });
  });

  it('al reemplazar, la actual va primero y las anteriores después, la más reciente antes', async () => {
    await put(adminToken, sample('uno', { version: '0.1' }));
    await put(adminToken, sample('uno', { version: '0.2' }));
    await put(adminToken, sample('uno', { version: '0.3' }));
    const items = (await versions(memberToken)).body as DocumentVersionItem[];
    expect(items.map((item) => [item.version, item.current])).toEqual([
      ['0.3', true],
      ['0.2', false],
      ['0.1', false],
      ['', false],
    ]);
    expect(items.at(-1)?.created).toBe(true);
    expect(items.filter((item) => item.created)).toHaveLength(1);
  });

  it('exige sesión y da 404 si no existe', async () => {
    await put(adminToken, sample('uno'));
    expect((await api('/documents/uno/versions')).status).toBe(401);
    expect((await versions(memberToken, 'nada')).status).toBe(404);
  });
});
