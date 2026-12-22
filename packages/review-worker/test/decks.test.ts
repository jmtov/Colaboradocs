import type { Deck, DeckBundle, DeckListItem } from '@colaboradocs/deck-core';
import { neutralTheme } from '@colaboradocs/themes';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  expectFullTimestamps,
  resetDatabase,
  tokenFor,
} from './helpers';

const deck = (id = 'charla', extra: Partial<Deck> = {}): Deck => ({
  version: 1,
  id,
  title: `Deck ${id}`,
  lang: 'es',
  theme: 'neutral',
  slides: [{ kind: 'content', body: [] }],
  ...extra,
});

const WOFF2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 1, 2, 3]);

let admin: string;
let member: string;

const putJson = (token: string, path: string, body: unknown) =>
  authed(token, path, { method: 'PUT', body: JSON.stringify(body) });

const putDraft = (token: string, content: unknown, expectedRevision = 0) =>
  putJson(token, '/admin/decks/charla/draft', { content, expectedRevision });

const publish = (token: string, expectedRevision: number) =>
  authed(token, '/admin/decks/charla/publish', {
    method: 'POST',
    body: JSON.stringify({ expectedRevision }),
  });

const putFile = (
  token: string,
  path: string,
  type: string,
  bytes: Uint8Array<ArrayBuffer>,
) =>
  authed(token, path, {
    method: 'PUT',
    headers: { 'Content-Type': type },
    body: bytes,
  });

afterEach(expectFullTimestamps);

beforeEach(async () => {
  await resetDatabase();
  admin = await tokenFor(await createReviewer('Admin', { isAdmin: true }));
  member = await tokenFor(await createReviewer('Persona'));
});

describe('temas', () => {
  it('un admin sube un tema y se lista; uno inválido se rechaza con detalles', async () => {
    expect(
      (await putJson(admin, '/admin/themes/neutral', neutralTheme)).status,
    ).toBe(201);
    expect(
      (await putJson(admin, '/admin/themes/neutral', neutralTheme)).status,
    ).toBe(200);
    const list = (await (await authed(admin, '/admin/themes')).json()) as {
      id: string;
      variants: number;
    }[];
    expect(list).toEqual([
      expect.objectContaining({ id: 'neutral', variants: 1 }),
    ]);

    const bad = await putJson(admin, '/admin/themes/neutral', {
      ...neutralTheme,
      fonts: [],
    });
    expect(bad.status).toBe(400);
    expect(
      ((await bad.json()) as { details: string[] }).details.join(),
    ).toContain('fuente');
  });

  it('quien no es admin no puede subir', async () => {
    expect(
      (await putJson(member, '/admin/themes/neutral', neutralTheme)).status,
    ).toBe(403);
  });

  it('las fuentes se guardan y se sirven con su tipo; solo tipos permitidos', async () => {
    await putJson(admin, '/admin/themes/neutral', neutralTheme);
    expect(
      (
        await putFile(
          admin,
          '/admin/themes/neutral/files/geist-400.woff2',
          'font/woff2',
          WOFF2,
        )
      ).status,
    ).toBe(204);
    const res = await authed(member, '/themes/neutral/files/geist-400.woff2');
    expect(res.headers.get('Content-Type')).toBe('font/woff2');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(WOFF2);
    expect(
      (
        await putFile(
          admin,
          '/admin/themes/neutral/files/x.js',
          'text/javascript',
          WOFF2,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await putFile(
          admin,
          '/admin/themes/nada/files/a.woff2',
          'font/woff2',
          WOFF2,
        )
      ).status,
    ).toBe(404);
    expect(
      (await authed(member, '/themes/neutral/files/otra.woff2')).status,
    ).toBe(404);
  });
});

describe('decks', () => {
  beforeEach(async () => {
    await putJson(admin, '/admin/themes/neutral', neutralTheme);
  });

  it('crea, reemplaza (guarda la versión anterior) y entrega deck + tema a quien tenga PIN', async () => {
    expect((await putJson(admin, '/admin/decks/charla', deck())).status).toBe(
      201,
    );
    expect(
      (
        await putJson(
          admin,
          '/admin/decks/charla',
          deck('charla', { title: 'Nuevo' }),
        )
      ).status,
    ).toBe(200);
    const bundle = (await (
      await authed(member, '/decks/charla')
    ).json()) as DeckBundle;
    expect(bundle.deck.title).toBe('Nuevo');
    expect(bundle.theme.id).toBe('neutral');
    const versions = await (await import('cloudflare:test')).env.DB.prepare(
      'SELECT COUNT(*) AS n FROM deck_versions',
    ).first<{ n: number }>();
    expect(versions?.n).toBe(1);
    const list = (await (
      await authed(member, '/decks')
    ).json()) as DeckListItem[];
    expect(list).toEqual([
      expect.objectContaining({ id: 'charla', title: 'Nuevo', slides: 1 }),
    ]);
  });

  it('sin PIN no se ve nada', async () => {
    const res = await (await import('./helpers')).api('/decks');
    expect(res.status).toBe(401);
  });

  it('rechaza: tema que no existe, id distinto al de la ruta y deck inválido', async () => {
    expect(
      (
        await putJson(
          admin,
          '/admin/decks/charla',
          deck('charla', { theme: 'otro' }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await putJson(admin, '/admin/decks/otra', deck('charla'))).status,
    ).toBe(400);
    const bad = await putJson(
      admin,
      '/admin/decks/charla',
      deck('charla', { slides: [{ kind: 'content', category: 99, body: [] }] }),
    );
    expect(bad.status).toBe(400);
    expect(
      ((await bad.json()) as { details: string[] }).details.length,
    ).toBeGreaterThan(0);
  });

  it('archivar lo oculta de la lista y del visor', async () => {
    await putJson(admin, '/admin/decks/charla', deck());
    expect(
      (await authed(admin, '/admin/decks/charla', { method: 'DELETE' })).status,
    ).toBe(204);
    expect((await authed(member, '/decks/charla')).status).toBe(404);
    expect(await (await authed(member, '/decks')).json()).toEqual([]);
  });

  it('los archivos del deck se guardan por ruta, se listan en el bundle y no admiten rutas raras', async () => {
    await putJson(admin, '/admin/decks/charla', deck());
    expect(
      (
        await putFile(
          admin,
          '/admin/decks/charla/files/qr.svg',
          'image/svg+xml',
          WOFF2,
        )
      ).status,
    ).toBe(204);
    expect(
      (
        await putFile(
          admin,
          '/admin/decks/charla/files/img/foto.png',
          'image/png',
          WOFF2,
        )
      ).status,
    ).toBe(204);
    expect(
      (
        await putFile(
          admin,
          '/admin/decks/charla/files/..%2Fsecreto',
          'image/png',
          WOFF2,
        )
      ).status,
    ).toBe(404);
    const bundle = (await (
      await authed(member, '/decks/charla')
    ).json()) as DeckBundle;
    expect(bundle.files).toEqual(['img/foto.png', 'qr.svg']);
    const res = await authed(member, '/decks/charla/files/img/foto.png');
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect((await authed(member, '/decks/charla/files/falta.png')).status).toBe(
      404,
    );
  });

  it('un archivo servido no puede ejecutar nada, con sesión ni por enlace compartido', async () => {
    await putJson(admin, '/admin/decks/charla', deck());
    await putFile(
      admin,
      '/admin/decks/charla/files/qr.svg',
      'image/svg+xml',
      WOFF2,
    );
    const share = await authed(admin, '/shares/deck/charla', {
      method: 'POST',
      body: JSON.stringify({ days: 7 }),
    });
    const { token } = (await share.json()) as { token: string };
    const responses = [
      await authed(member, '/decks/charla/files/qr.svg'),
      await api(`/public/share/${token}/files/deck/qr.svg`),
    ];
    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Content-Security-Policy')).toContain('sandbox');
    }
  });
});

describe('borradores y temas completos', () => {
  beforeEach(async () => {
    await putJson(admin, '/admin/themes/neutral', neutralTheme);
    await putJson(admin, '/admin/decks/charla', deck());
  });

  it('cualquier PIN pide los temas completos', async () => {
    const themes = (await (await authed(member, '/themes')).json()) as {
      id: string;
    }[];
    expect(themes.map((t) => t.id)).toEqual(['neutral']);
  });

  it('guarda un borrador incompleto sin validarlo, y no toca lo publicado', async () => {
    const draft = deck('charla', {
      title: 'Borrador',
      slides: [{ kind: 'content', category: 99, body: [] }],
    });
    expect((await putDraft(admin, draft)).status).toBe(200);
    const got = (await (
      await authed(admin, '/admin/decks/charla/draft')
    ).json()) as { content: Deck };
    expect(got.content.title).toBe('Borrador');
    const published = (await (
      await authed(member, '/decks/charla')
    ).json()) as DeckBundle;
    expect(published.deck.title).toBe('Deck charla');
    const list = (await (
      await authed(admin, '/decks')
    ).json()) as DeckListItem[];
    expect(list[0]?.hasDraft).toBe(true);
  });

  it('rechaza un borrador con otro id o sin slides, y para un deck que no existe', async () => {
    expect((await putDraft(admin, deck('otra'))).status).toBe(400);
    expect((await putDraft(admin, { id: 'charla' })).status).toBe(400);
    expect(
      (
        await putJson(admin, '/admin/decks/nada/draft', {
          content: deck('nada'),
          expectedRevision: 0,
        })
      ).status,
    ).toBe(404);
  });

  it('publicar valida: uno inválido se rechaza y el borrador queda; uno válido reemplaza y se borra', async () => {
    await putDraft(
      admin,
      deck('charla', { slides: [{ kind: 'content', category: 99, body: [] }] }),
    );
    expect((await publish(admin, 1)).status).toBe(400);
    expect((await authed(admin, '/admin/decks/charla/draft')).status).toBe(200);

    await putDraft(admin, deck('charla', { title: 'Listo' }), 1);
    expect((await publish(admin, 2)).status).toBe(204);
    const bundle = (await (
      await authed(member, '/decks/charla')
    ).json()) as DeckBundle;
    expect(bundle.deck.title).toBe('Listo');
    expect((await authed(admin, '/admin/decks/charla/draft')).status).toBe(404);
  });

  it('descartar borra el borrador; quien no edita no toca borradores', async () => {
    await putDraft(admin, deck());
    expect((await authed(member, '/admin/decks/charla/draft')).status).toBe(
      404,
    );
    expect((await putDraft(member, deck(), 1)).status).toBe(403);
    expect(
      (await authed(admin, '/admin/decks/charla/draft', { method: 'DELETE' }))
        .status,
    ).toBe(204);
    expect((await authed(admin, '/admin/decks/charla/draft')).status).toBe(404);
  });
});
