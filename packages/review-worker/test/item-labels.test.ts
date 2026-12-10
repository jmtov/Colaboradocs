import { env } from 'cloudflare:test';
import type { DeckListItem } from '@colaboradocs/deck-core';
import type { DocumentListItem, Label, Task } from '@colaboradocs/review-core';
import { neutralTheme } from '@colaboradocs/themes';
import { beforeEach, describe, expect, it } from 'vitest';
import { authed, createReviewer, resetDatabase, tokenFor } from './helpers';

let adminToken: string;
let memberToken: string;
let agentToken: string;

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

async function label(text: string) {
  const response = await send(adminToken, 'POST', '/admin/labels', {
    name: text,
  });
  const { id, name } = (await response.json()) as Label;
  return { id, name };
}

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

const deck = (id: string) => ({
  version: 1,
  id,
  title: `Deck ${id}`,
  lang: 'es',
  theme: 'neutral',
  slides: [{ kind: 'content', body: [] }],
});

async function documents(token = memberToken, query = '') {
  return (await (
    await authed(token, `/documents${query}`)
  ).json()) as DocumentListItem[];
}

async function decks(token = memberToken, query = '') {
  return (await (
    await authed(token, `/decks${query}`)
  ).json()) as DeckListItem[];
}

beforeEach(async () => {
  await resetDatabase();
  adminToken = await tokenFor(await createReviewer('Admin', { isAdmin: true }));
  memberToken = await tokenFor(await createReviewer('Persona'));
  agentToken = await tokenFor(
    await createReviewer('Claude', { isAgent: true }),
  );
  await send(adminToken, 'PUT', '/admin/themes/neutral', neutralTheme as never);
  await send(adminToken, 'PUT', '/admin/documents/uno', doc('uno'));
  await send(adminToken, 'PUT', '/admin/documents/dos', doc('dos'));
  await send(adminToken, 'PUT', '/admin/decks/charla', deck('charla'));
});

describe('etiquetas en documentos', () => {
  it('un admin deja varias etiquetas, por nombre; la lista las trae y la lista vacía las quita', async () => {
    const b = await label('B');
    const a = await label('A');
    const set = await send(adminToken, 'PUT', '/admin/documents/uno/labels', {
      labelIds: [b.id, a.id],
    });
    expect(set.status).toBe(200);
    expect(await set.json()).toEqual([a, b]);
    const byId = new Map((await documents()).map((item) => [item.id, item]));
    expect(byId.get('uno')?.labels).toEqual([a, b]);
    expect(byId.get('dos')?.labels).toEqual([]);

    await send(adminToken, 'PUT', '/admin/documents/uno/labels', {
      labelIds: [],
    });
    expect((await documents()).every((item) => item.labels.length === 0)).toBe(
      true,
    );
  });

  it('?label= trae solo los que la llevan', async () => {
    const a = await label('A');
    await send(adminToken, 'PUT', '/admin/documents/dos/labels', {
      labelIds: [a.id],
    });
    expect(
      (await documents(memberToken, `?label=${a.id}`)).map((item) => item.id),
    ).toEqual(['dos']);
  });

  it('volver a subir el documento no pierde sus etiquetas', async () => {
    const a = await label('A');
    await send(adminToken, 'PUT', '/admin/documents/uno/labels', {
      labelIds: [a.id],
    });
    await send(adminToken, 'PUT', '/admin/documents/uno', {
      ...doc('uno'),
      version: '0.2',
    });
    const uno = (await documents()).find((item) => item.id === 'uno');
    expect(uno).toMatchObject({ version: '0.2', labels: [a] });
  });

  it('una etiqueta que no existe, un documento que no existe o un cuerpo roto se rechazan', async () => {
    const put = (path: string, body: Record<string, unknown>) =>
      send(adminToken, 'PUT', path, body);
    expect(
      (await put('/admin/documents/uno/labels', { labelIds: ['nada'] })).status,
    ).toBe(400);
    expect(
      (await put('/admin/documents/uno/labels', { labelIds: 'a' })).status,
    ).toBe(400);
    expect(
      (await put('/admin/documents/nada/labels', { labelIds: [] })).status,
    ).toBe(404);
  });

  it('quien no es admin (persona o agente) no las cambia', async () => {
    const a = await label('A');
    for (const token of [memberToken, agentToken]) {
      expect(
        (
          await send(token, 'PUT', '/admin/documents/uno/labels', {
            labelIds: [a.id],
          })
        ).status,
      ).toBe(403);
    }
  });
});

describe('etiquetas en presentaciones', () => {
  it('un admin las deja, la lista las trae y se filtra con ?label=', async () => {
    const a = await label('A');
    const set = await send(adminToken, 'PUT', '/admin/decks/charla/labels', {
      labelIds: [a.id],
    });
    expect(set.status).toBe(200);
    expect((await decks())[0]?.labels).toEqual([a]);
    expect(await decks(memberToken, `?label=${a.id}`)).toHaveLength(1);
    expect(await decks(memberToken, '?label=otra')).toHaveLength(0);
  });

  it('una persona no las cambia; una presentación que no existe da 404', async () => {
    const a = await label('A');
    expect(
      (
        await send(memberToken, 'PUT', '/admin/decks/charla/labels', {
          labelIds: [a.id],
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await send(adminToken, 'PUT', '/admin/decks/nada/labels', {
          labelIds: [],
        })
      ).status,
    ).toBe(404);
  });
});

describe('etiquetas en tareas y un solo catálogo', () => {
  it('una tarea lleva varias etiquetas; el filtro por etiqueta mira todas', async () => {
    const a = await label('A');
    const b = await label('B');
    const make = async (title: string, labelIds: string[]) =>
      (await (
        await send(memberToken, 'POST', '/tasks', {
          title,
          dueDate: '2026-12-01',
          labelIds,
        })
      ).json()) as Task;
    const both = await make('ambas', [a.id, b.id]);
    await make('solo b', [b.id]);
    expect(both.labels).toEqual([a, b]);
    const titles = async (query: string) =>
      ((await (await authed(memberToken, `/tasks${query}`)).json()) as Task[])
        .map((task) => task.title)
        .sort();
    expect(await titles(`?label=${a.id}`)).toEqual(['ambas']);
    expect(await titles(`?label=${b.id}`)).toEqual(['ambas', 'solo b']);
  });

  it('borrar una etiqueta la suelta de tareas, documentos y presentaciones, sin borrarlos', async () => {
    const a = await label('A');
    await send(adminToken, 'PUT', '/admin/documents/uno/labels', {
      labelIds: [a.id],
    });
    await send(adminToken, 'PUT', '/admin/decks/charla/labels', {
      labelIds: [a.id],
    });
    const task = (await (
      await send(memberToken, 'POST', '/tasks', {
        title: 'x',
        dueDate: '2026-12-01',
        labelIds: [a.id],
      })
    ).json()) as Task;
    expect(
      (await send(adminToken, 'DELETE', `/admin/labels/${a.id}`)).status,
    ).toBe(204);
    expect((await documents()).map((item) => item.labels)).toEqual([[], []]);
    expect((await decks())[0]?.labels).toEqual([]);
    const tasks = (await (
      await authed(memberToken, '/tasks')
    ).json()) as Task[];
    expect(tasks).toEqual([
      expect.objectContaining({ id: task.id, labels: [] }),
    ]);
    const left = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM item_labels',
    ).first<{
      n: number;
    }>();
    expect(left?.n).toBe(0);
  });

  it('borrar una tarea borra sus filas de etiquetas', async () => {
    const a = await label('A');
    const task = (await (
      await send(memberToken, 'POST', '/tasks', {
        title: 'x',
        dueDate: '2026-12-01',
        labelIds: [a.id],
      })
    ).json()) as Task;
    await send(memberToken, 'DELETE', `/tasks/${task.id}`);
    const left = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM item_labels',
    ).first<{
      n: number;
    }>();
    expect(left?.n).toBe(0);
  });

  it('renombrar se ve en los tres', async () => {
    const a = await label('Vieja');
    await send(adminToken, 'PUT', '/admin/documents/uno/labels', {
      labelIds: [a.id],
    });
    await send(adminToken, 'PUT', '/admin/decks/charla/labels', {
      labelIds: [a.id],
    });
    await send(adminToken, 'PATCH', `/admin/labels/${a.id}`, { name: 'Nueva' });
    expect(
      (await documents()).find((item) => item.id === 'uno')?.labels[0]?.name,
    ).toBe('Nueva');
    expect((await decks())[0]?.labels[0]?.name).toBe('Nueva');
  });
});
