import type {
  CatalogLabel,
  Label,
  LabelGroup,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

let adminToken: string;
let anaToken: string;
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

async function createGroup(name: string) {
  const response = await send(adminToken, 'POST', '/admin/label-groups', {
    name,
  });
  return {
    status: response.status,
    group: (await response.json()) as LabelGroup,
  };
}

async function createLabel(name: string, groupId?: string | null) {
  const response = await send(adminToken, 'POST', '/admin/labels', {
    name,
    ...(groupId === undefined ? {} : { groupId }),
  });
  return {
    status: response.status,
    label: (await response.json()) as CatalogLabel,
  };
}

const catalog = async () =>
  (await (await authed(anaToken, '/labels')).json()) as CatalogLabel[];

beforeEach(async () => {
  await resetDatabase();
  const admin: TestReviewer = await createReviewer('Admin', { isAdmin: true });
  const ana = await createReviewer('Ana');
  const agent = await createReviewer('Agente', { isAgent: true });
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  agentToken = await tokenFor(agent);
});

describe('grupos de etiquetas', () => {
  it('un admin crea, renombra y borra grupos; todas las personas los ven', async () => {
    const { status, group } = await createGroup('Áreas');
    expect(status).toBe(201);
    expect(await (await authed(anaToken, '/label-groups')).json()).toEqual([
      group,
    ]);
    const renamed = await send(
      adminToken,
      'PATCH',
      `/admin/label-groups/${group.id}`,
      { name: 'Frentes' },
    );
    expect(await renamed.json()).toEqual({ id: group.id, name: 'Frentes' });
    expect(
      (await send(adminToken, 'DELETE', `/admin/label-groups/${group.id}`))
        .status,
    ).toBe(204);
    expect(await (await authed(anaToken, '/label-groups')).json()).toEqual([]);
  });

  it('una persona o el agente no los administran', async () => {
    for (const token of [anaToken, agentToken]) {
      expect(
        (await send(token, 'POST', '/admin/label-groups', { name: 'X' }))
          .status,
      ).toBe(403);
    }
    const { group } = await createGroup('Áreas');
    expect(
      (await send(anaToken, 'DELETE', `/admin/label-groups/${group.id}`))
        .status,
    ).toBe(403);
  });

  it('el nombre no se repite sin distinguir mayúsculas ni acentos; vacío o largo se rechaza', async () => {
    await createGroup('Áreas');
    expect((await createGroup('areas')).status).toBe(409);
    expect((await createGroup('  ')).status).toBe(400);
    expect((await createGroup('x'.repeat(41))).status).toBe(400);
  });

  it('una etiqueta se crea con grupo, se mueve de grupo y se deja sin grupo', async () => {
    const { group: uno } = await createGroup('Uno');
    const { group: dos } = await createGroup('Dos');
    const { label } = await createLabel('Salud', uno.id);
    expect(label.groupId).toBe(uno.id);
    const moved = await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
      groupId: dos.id,
    });
    expect(await moved.json()).toEqual({ ...label, groupId: dos.id });
    // Cambiar solo el grupo no toca el nombre; cambiar solo el nombre no toca el grupo.
    const renamed = await send(
      adminToken,
      'PATCH',
      `/admin/labels/${label.id}`,
      {
        name: 'Salud pública',
      },
    );
    expect(await renamed.json()).toEqual({
      id: label.id,
      name: 'Salud pública',
      groupId: dos.id,
      description: null,
      icon: null,
      color: null,
    });
    const freed = await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
      groupId: null,
    });
    expect(((await freed.json()) as CatalogLabel).groupId).toBeNull();
  });

  it('un grupo que no existe se rechaza, y un cambio vacío también', async () => {
    expect((await createLabel('Salud', 'no-existe')).status).toBe(400);
    const { label } = await createLabel('Salud');
    const bad = await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
      groupId: 'no-existe',
    });
    expect(bad.status).toBe(400);
    const empty = await send(
      adminToken,
      'PATCH',
      `/admin/labels/${label.id}`,
      {},
    );
    expect(empty.status).toBe(400);
  });

  it('borrar un grupo deja sus etiquetas sin grupo, no las borra', async () => {
    const { group } = await createGroup('Uno');
    await createLabel('Salud', group.id);
    await createLabel('Finanzas');
    await send(adminToken, 'DELETE', `/admin/label-groups/${group.id}`);
    const labels = await catalog();
    expect(labels.map((label) => label.name)).toEqual(['Finanzas', 'Salud']);
    expect(labels.every((label) => label.groupId === null)).toBe(true);
  });

  it('el catálogo trae el grupo de cada etiqueta, pero las de un elemento solo id y nombre', async () => {
    const { group } = await createGroup('Uno');
    const { label } = await createLabel('Salud', group.id);
    expect(await catalog()).toEqual([label]);
    const task = await send(anaToken, 'POST', '/tasks', {
      title: 'Algo',
      dueDate: '2026-12-01',
      labelIds: [label.id],
    });
    const { labels } = (await task.json()) as { labels: Label[] };
    expect(labels).toEqual([{ id: label.id, name: 'Salud' }]);
  });
});
