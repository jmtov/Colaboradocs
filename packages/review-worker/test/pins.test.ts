import { MAX_PINS, type Pin } from '@colaboradocs/review-core';
import { neutralTheme } from '@colaboradocs/themes';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  resetDatabase,
  tokenFor,
} from './helpers';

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

const doc = (id: string) => ({
  id,
  title: `Documento ${id}`,
  version: '0.1',
  updated: '2026-11-10',
  sources: [],
  sections: [
    {
      id: 'intro',
      num: '1',
      title: 'Intro',
      status: 'borrador',
      html: '<p>x</p>',
    },
  ],
});

const pins = async (token: string) =>
  (await (await authed(token, '/pins')).json()) as Pin[];

beforeEach(async () => {
  await resetDatabase();
  adminToken = await tokenFor(await createReviewer('Admin', { isAdmin: true }));
  anaToken = await tokenFor(await createReviewer('Ana'));
  luisToken = await tokenFor(await createReviewer('Luis'));
  await send(adminToken, 'PUT', '/admin/themes/neutral', neutralTheme as never);
  await send(adminToken, 'PUT', '/admin/documents/uno', doc('uno'));
  await send(adminToken, 'PUT', '/admin/documents/dos', doc('dos'));
  await send(adminToken, 'PUT', '/admin/decks/charla', {
    version: 1,
    id: 'charla',
    title: 'Charla',
    lang: 'es',
    theme: 'neutral',
    slides: [{ kind: 'content', body: [] }],
  });
});

async function newLabel(name: string) {
  const response = await send(adminToken, 'POST', '/admin/labels', { name });
  return ((await response.json()) as { id: string }).id;
}

describe('fijados', () => {
  it('fija documentos, presentaciones y etiquetas; la lista trae el más reciente primero', async () => {
    const label = await newLabel('Salud');
    expect(await pins(anaToken)).toEqual([]);
    await send(anaToken, 'PUT', '/pins/document/uno');
    await send(anaToken, 'PUT', '/pins/deck/charla');
    const last = await send(anaToken, 'PUT', `/pins/label/${label}`);
    expect(last.status).toBe(200);
    expect(await last.json()).toEqual([
      { kind: 'label', id: label },
      { kind: 'deck', id: 'charla' },
      { kind: 'document', id: 'uno' },
    ]);
  });

  it('cada persona ve y cambia solo los suyos', async () => {
    await send(anaToken, 'PUT', '/pins/document/uno');
    expect(await pins(luisToken)).toEqual([]);
    await send(luisToken, 'DELETE', '/pins/document/uno');
    expect(await pins(anaToken)).toEqual([{ kind: 'document', id: 'uno' }]);
  });

  it('volver a fijar lo mismo no duplica; quitar lo deja fuera, y quitar lo que no está no falla', async () => {
    await send(anaToken, 'PUT', '/pins/document/uno');
    await send(anaToken, 'PUT', '/pins/document/uno');
    expect(await pins(anaToken)).toHaveLength(1);
    const removed = await send(anaToken, 'DELETE', '/pins/document/uno');
    expect(removed.status).toBe(200);
    expect(await pins(anaToken)).toEqual([]);
    expect((await send(anaToken, 'DELETE', '/pins/document/uno')).status).toBe(
      200,
    );
  });

  it('no fija lo que no existe ni un tipo desconocido', async () => {
    expect((await send(anaToken, 'PUT', '/pins/document/nada')).status).toBe(
      404,
    );
    expect((await send(anaToken, 'PUT', '/pins/label/nada')).status).toBe(404);
    expect((await send(anaToken, 'PUT', '/pins/tarea/uno')).status).toBe(400);
    expect(await pins(anaToken)).toEqual([]);
  });

  it('tiene tope; con el tope lleno no deja fijar otra cosa, pero sí repetir una fijada', async () => {
    for (let index = 0; index < MAX_PINS; index += 1) {
      await send(
        adminToken,
        'PUT',
        `/admin/documents/d${index}`,
        doc(`d${index}`),
      );
      expect(
        (await send(anaToken, 'PUT', `/pins/document/d${index}`)).status,
      ).toBe(200);
    }
    expect((await send(anaToken, 'PUT', '/pins/document/uno')).status).toBe(
      400,
    );
    expect((await send(anaToken, 'PUT', '/pins/document/d0')).status).toBe(200);
    expect(await pins(anaToken)).toHaveLength(MAX_PINS);
  });

  it('pide sesión', async () => {
    expect((await api('/pins')).status).toBe(401);
  });
});
