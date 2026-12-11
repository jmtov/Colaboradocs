import { env } from 'cloudflare:test';
import type {
  CatalogLabel,
  LabelAssignment,
  LabelDetail,
  LabelRole,
  PersonProfile,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

let admin: TestReviewer;
let ana: TestReviewer;
let luis: TestReviewer;
let marta: TestReviewer;
let agent: TestReviewer;
let adminToken: string;
let anaToken: string;
let luisToken: string;
let martaToken: string;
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

async function createLabel(name = 'Salud') {
  const response = await send(adminToken, 'POST', '/admin/labels', { name });
  return (await response.json()) as CatalogLabel;
}

async function createRole(name: string, permissions: string[] = []) {
  const response = await send(adminToken, 'POST', '/admin/label-roles', {
    name,
    permissions,
  });
  return {
    status: response.status,
    role: (await response.json()) as LabelRole,
  };
}

const assign = (
  token: string,
  labelId: string,
  assignments: { roleId: string; personId: string }[],
) => send(token, 'PUT', `/labels/${labelId}/assignments`, { assignments });

async function detail(token: string, labelId: string) {
  const response = await authed(token, `/labels/${labelId}`);
  return {
    status: response.status,
    label: (await response.json()) as LabelDetail,
  };
}

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  luis = await createReviewer('Luis');
  marta = await createReviewer('Marta');
  agent = await createReviewer('Claude', { isAgent: true });
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
  martaToken = await tokenFor(marta);
  agentToken = await tokenFor(agent);
});

describe('roles de etiqueta (catálogo)', () => {
  it('los crea un admin, con sus permisos; todas las personas los ven', async () => {
    const { status, role } = await createRole('Responsable', [
      'label:assign',
      'label:edit',
    ]);
    expect(status).toBe(201);
    expect(role.permissions).toEqual(['label:edit', 'label:assign']);
    const seen = await authed(anaToken, '/label-roles');
    expect(seen.status).toBe(200);
    expect(await seen.json()).toEqual([role]);
  });

  it('ni la persona ni el agente crean, cambian ni borran roles', async () => {
    const { role } = await createRole('Apoyo');
    for (const token of [anaToken, agentToken]) {
      expect(
        (await send(token, 'POST', '/admin/label-roles', { name: 'X' })).status,
      ).toBe(403);
      expect(
        (
          await send(token, 'PATCH', `/admin/label-roles/${role.id}`, {
            name: 'Y',
          })
        ).status,
      ).toBe(403);
      expect(
        (await send(token, 'DELETE', `/admin/label-roles/${role.id}`)).status,
      ).toBe(403);
    }
  });

  it('rechaza un permiso fuera del catálogo y un nombre repetido (sin distinguir mayúsculas ni acentos)', async () => {
    expect((await createRole('X', ['labels:admin'])).status).toBe(400);
    await createRole('Coordinación');
    expect((await createRole('coordinacion')).status).toBe(409);
  });

  it('se cambian el nombre y los permisos; sin enviar permisos, se conservan', async () => {
    const { role } = await createRole('Apoyo', ['label:edit']);
    const renamed = await send(
      adminToken,
      'PATCH',
      `/admin/label-roles/${role.id}`,
      { name: 'Apoyo técnico' },
    );
    expect(await renamed.json()).toEqual({
      id: role.id,
      name: 'Apoyo técnico',
      permissions: ['label:edit'],
    });
    const changed = await send(
      adminToken,
      'PATCH',
      `/admin/label-roles/${role.id}`,
      { permissions: [] },
    );
    expect(((await changed.json()) as LabelRole).permissions).toEqual([]);
  });

  it('borrar un rol en uso lo suelta de las etiquetas, sin borrar la etiqueta ni a la persona', async () => {
    const label = await createLabel();
    const { role } = await createRole('Responsable', ['label:edit']);
    await assign(adminToken, label.id, [{ roleId: role.id, personId: ana.id }]);
    expect(
      (await send(adminToken, 'DELETE', `/admin/label-roles/${role.id}`))
        .status,
    ).toBe(204);
    const after = await detail(adminToken, label.id);
    expect(after.label.assignments).toEqual([]);
    expect(after.label.name).toBe('Salud');
    expect((await detail(anaToken, label.id)).label.canEdit).toBe(false);
  });
});

describe('descripción y asignaciones de una etiqueta', () => {
  it('una etiqueta nueva no tiene descripción ni responsables', async () => {
    const label = await createLabel();
    const { status, label: seen } = await detail(anaToken, label.id);
    expect(status).toBe(200);
    expect(seen).toMatchObject({
      description: null,
      assignments: [],
      canEdit: false,
      canAssign: false,
    });
  });

  it('un admin edita la descripción y asigna sin tener rol', async () => {
    const label = await createLabel();
    const { role } = await createRole('Responsable');
    expect(
      (
        await send(adminToken, 'PATCH', `/labels/${label.id}`, {
          description: '  Lo de salud  ',
        })
      ).status,
    ).toBe(200);
    const done = await assign(adminToken, label.id, [
      { roleId: role.id, personId: ana.id },
    ]);
    expect(done.status).toBe(200);
    const seen = await detail(adminToken, label.id);
    expect(seen.label).toMatchObject({
      description: 'Lo de salud',
      canEdit: true,
      canAssign: true,
    });
    expect(seen.label.assignments).toEqual([
      {
        roleId: role.id,
        person: { id: ana.id, name: 'Ana', avatarAt: null },
      },
    ] satisfies LabelAssignment[]);
  });

  it('con un rol con label:edit, la persona edita la descripción pero no asigna', async () => {
    const label = await createLabel();
    const { role } = await createRole('Apoyo', ['label:edit']);
    await assign(adminToken, label.id, [{ roleId: role.id, personId: ana.id }]);
    const seen = await detail(anaToken, label.id);
    expect(seen.label).toMatchObject({ canEdit: true, canAssign: false });
    expect(
      (
        await send(anaToken, 'PATCH', `/labels/${label.id}`, {
          description: 'Mejor texto',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await assign(anaToken, label.id, [
          { roleId: role.id, personId: luis.id },
        ])
      ).status,
    ).toBe(403);
  });

  it('icono y color: quien tiene label:edit los cambia, un valor fuera del catálogo se rechaza y quien solo asigna no puede', async () => {
    const label = await createLabel();
    const { role: editor } = await createRole('Apoyo', ['label:edit']);
    const { role: assigner } = await createRole('Responsable', [
      'label:assign',
    ]);
    await assign(adminToken, label.id, [
      { roleId: editor.id, personId: ana.id },
      { roleId: assigner.id, personId: luis.id },
    ]);
    const done = await send(anaToken, 'PATCH', `/labels/${label.id}`, {
      icon: 'shield',
      color: 'purple',
    });
    expect(done.status).toBe(200);
    expect(await done.json()).toMatchObject({
      icon: 'shield',
      color: 'purple',
    });
    expect(
      (
        await send(anaToken, 'PATCH', `/labels/${label.id}`, {
          color: 'fucsia',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send(luisToken, 'PATCH', `/labels/${label.id}`, {
          color: 'blue',
        })
      ).status,
    ).toBe(403);
    // el catálogo los trae; quitarlos con null no toca la descripción
    await send(adminToken, 'PATCH', `/labels/${label.id}`, {
      description: 'Texto',
    });
    await send(adminToken, 'PATCH', `/labels/${label.id}`, { icon: null });
    const list = (await (
      await authed(anaToken, '/labels')
    ).json()) as CatalogLabel[];
    expect(list).toEqual([
      { ...label, description: 'Texto', icon: null, color: 'purple' },
    ]);
    // renombrar no los pierde
    await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
      name: 'Otro',
    });
    expect((await detail(adminToken, label.id)).label).toMatchObject({
      color: 'purple',
    });
  });

  it('con un rol con label:assign, la persona asigna pero no edita la descripción', async () => {
    const label = await createLabel();
    const { role: lead } = await createRole('Responsable', ['label:assign']);
    const { role: support } = await createRole('Apoyo');
    await assign(adminToken, label.id, [{ roleId: lead.id, personId: ana.id }]);
    expect(
      (
        await assign(anaToken, label.id, [
          { roleId: lead.id, personId: ana.id },
          { roleId: support.id, personId: luis.id },
        ])
      ).status,
    ).toBe(200);
    expect(
      (
        await send(anaToken, 'PATCH', `/labels/${label.id}`, {
          description: 'x',
        })
      ).status,
    ).toBe(403);
  });

  it('el rol vale solo en su etiqueta: en otra, la persona no puede nada', async () => {
    const salud = await createLabel('Salud');
    const tierra = await createLabel('Tierra');
    const { role } = await createRole('Responsable', [
      'label:edit',
      'label:assign',
    ]);
    await assign(adminToken, salud.id, [{ roleId: role.id, personId: ana.id }]);
    expect(
      (
        await send(anaToken, 'PATCH', `/labels/${tierra.id}`, {
          description: 'x',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await assign(anaToken, tierra.id, [
          { roleId: role.id, personId: ana.id },
        ])
      ).status,
    ).toBe(403);
    expect((await detail(anaToken, tierra.id)).label.canEdit).toBe(false);
  });

  it('una persona sin rol y el agente no pueden nada', async () => {
    const label = await createLabel();
    for (const token of [martaToken, agentToken]) {
      expect(
        (
          await send(token, 'PATCH', `/labels/${label.id}`, {
            description: 'x',
          })
        ).status,
      ).toBe(403);
      expect((await assign(token, label.id, [])).status).toBe(403);
    }
  });

  it('una persona puede tener roles distintos en etiquetas distintas, y varias comparten un rol', async () => {
    const salud = await createLabel('Salud');
    const tierra = await createLabel('Tierra');
    const { role: lead } = await createRole('Responsable', ['label:edit']);
    const { role: support } = await createRole('Apoyo');
    await assign(adminToken, salud.id, [
      { roleId: lead.id, personId: ana.id },
      { roleId: lead.id, personId: luis.id },
    ]);
    await assign(adminToken, tierra.id, [
      { roleId: support.id, personId: ana.id },
    ]);
    expect((await detail(luisToken, salud.id)).label.canEdit).toBe(true);
    expect((await detail(anaToken, salud.id)).label.canEdit).toBe(true);
    expect((await detail(anaToken, tierra.id)).label.canEdit).toBe(false);
    expect((await detail(anaToken, salud.id)).label.assignments).toHaveLength(
      2,
    );
  });

  it('poner las asignaciones reemplaza la lista; vacía las quita todas', async () => {
    const label = await createLabel();
    const { role } = await createRole('Responsable');
    await assign(adminToken, label.id, [{ roleId: role.id, personId: ana.id }]);
    await assign(adminToken, label.id, [
      { roleId: role.id, personId: luis.id },
    ]);
    expect(
      (await detail(adminToken, label.id)).label.assignments.map(
        (item) => item.person.name,
      ),
    ).toEqual(['Luis']);
    await assign(adminToken, label.id, []);
    expect((await detail(adminToken, label.id)).label.assignments).toEqual([]);
  });

  it('rechaza un rol que no existe, una persona que no existe y un agente', async () => {
    const label = await createLabel();
    const { role } = await createRole('Responsable');
    const unknown = crypto.randomUUID();
    expect(
      (
        await assign(adminToken, label.id, [
          { roleId: unknown, personId: ana.id },
        ])
      ).status,
    ).toBe(400);
    expect(
      (
        await assign(adminToken, label.id, [
          { roleId: role.id, personId: unknown },
        ])
      ).status,
    ).toBe(400);
    expect(
      (
        await assign(adminToken, label.id, [
          { roleId: role.id, personId: agent.id },
        ])
      ).status,
    ).toBe(400);
  });

  it('una persona revocada no sale entre los responsables ni conserva el permiso', async () => {
    const label = await createLabel();
    const { role } = await createRole('Responsable', ['label:edit']);
    await assign(adminToken, label.id, [
      { roleId: role.id, personId: ana.id },
      { roleId: role.id, personId: luis.id },
    ]);
    await send(adminToken, 'DELETE', `/admin/reviewers/${luis.id}`);
    expect(
      (await detail(adminToken, label.id)).label.assignments.map(
        (item) => item.person.name,
      ),
    ).toEqual(['Ana']);
    expect((await authed(luisToken, `/labels/${label.id}`)).status).toBe(401);
  });

  it('la descripción vacía se quita; una muy larga se rechaza; una etiqueta que no existe da 404', async () => {
    const label = await createLabel();
    await send(adminToken, 'PATCH', `/labels/${label.id}`, {
      description: 'Algo',
    });
    await send(adminToken, 'PATCH', `/labels/${label.id}`, {
      description: '  ',
    });
    expect((await detail(adminToken, label.id)).label.description).toBeNull();
    expect(
      (
        await send(adminToken, 'PATCH', `/labels/${label.id}`, {
          description: 'x'.repeat(501),
        })
      ).status,
    ).toBe(400);
    expect((await detail(adminToken, 'no-existe')).status).toBe(404);
    expect(
      (
        await send(adminToken, 'PATCH', '/labels/no-existe', {
          description: 'x',
        })
      ).status,
    ).toBe(404);
  });

  it('borrar la etiqueta borra sus asignaciones; la descripción sobrevive a renombrarla', async () => {
    const label = await createLabel();
    const { role } = await createRole('Responsable');
    await send(adminToken, 'PATCH', `/labels/${label.id}`, {
      description: 'Texto',
    });
    await assign(adminToken, label.id, [{ roleId: role.id, personId: ana.id }]);
    await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
      name: 'Salud pública',
    });
    expect((await detail(adminToken, label.id)).label).toMatchObject({
      name: 'Salud pública',
      description: 'Texto',
    });
    await send(adminToken, 'DELETE', `/admin/labels/${label.id}`);
    const left = await env.DB.prepare(
      'SELECT COUNT(*) AS total FROM label_assignments',
    ).first<{ total: number }>();
    expect(left?.total).toBe(0);
  });

  it('el catálogo trae la descripción de cada etiqueta', async () => {
    const label = await createLabel();
    await send(adminToken, 'PATCH', `/labels/${label.id}`, {
      description: 'Texto',
    });
    const list = (await (
      await authed(anaToken, '/labels')
    ).json()) as CatalogLabel[];
    expect(list).toEqual([{ ...label, description: 'Texto' }]);
  });
});

describe('ficha de una persona', () => {
  it('trae su rol y las etiquetas donde tiene un rol, con el nombre de cada rol', async () => {
    const salud = await createLabel('Salud');
    const { role: lider } = await createRole('Líder');
    const { role: apoyo } = await createRole('Apoyo');
    await assign(adminToken, salud.id, [
      { roleId: lider.id, personId: ana.id },
      { roleId: apoyo.id, personId: ana.id },
    ]);
    const response = await authed(martaToken, `/people/${ana.id}`);
    expect(response.status).toBe(200);
    const profile = (await response.json()) as PersonProfile;
    expect(profile).toMatchObject({ id: ana.id, name: 'Ana' });
    expect(profile.labels).toHaveLength(1);
    expect(profile.labels[0]).toMatchObject({
      id: salud.id,
      name: 'Salud',
      roles: ['Apoyo', 'Líder'],
    });
  });

  it('sin roles, la lista va vacía; si no existe o no hay sesión, no se entrega', async () => {
    const profile = (await (
      await authed(martaToken, `/people/${luis.id}`)
    ).json()) as PersonProfile;
    expect(profile.labels).toEqual([]);
    expect((await authed(martaToken, '/people/nadie')).status).toBe(404);
    expect((await authed('', `/people/${luis.id}`)).status).toBe(401);
  });
});
