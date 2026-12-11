import type {
  CatalogLabel,
  LabelDetail,
  LabelRole,
  Task,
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
let adminToken: string;
let anaToken: string;
let luisToken: string;
let eje: CatalogLabel;
let otro: CatalogLabel;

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

async function createLabel(name: string) {
  const response = await send(adminToken, 'POST', '/admin/labels', { name });
  return (await response.json()) as CatalogLabel;
}

async function createRole(name: string, permissions: string[]) {
  const response = await send(adminToken, 'POST', '/admin/label-roles', {
    name,
    permissions,
  });
  return (await response.json()) as LabelRole;
}

async function giveRole(role: LabelRole, label: CatalogLabel, person: string) {
  const response = await send(
    adminToken,
    'PUT',
    `/labels/${label.id}/assignments`,
    { assignments: [{ roleId: role.id, personId: person }] },
  );
  expect(response.status).toBe(200);
}

/** Una tarea del admin (no es de Ana), asignada a Luis y con las etiquetas dadas. */
async function adminTask(labelIds: string[]) {
  const response = await send(adminToken, 'POST', '/tasks', {
    title: 'Preparar la lista',
    dueDate: '2026-12-20',
    assigneeId: luis.id,
    labelIds,
  });
  expect(response.status).toBe(201);
  return (await response.json()) as Task;
}

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  luis = await createReviewer('Luis');
  marta = await createReviewer('Marta');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
  eje = await createLabel('Comunicación');
  otro = await createLabel('Finanzas');
  // Ana cuida «Comunicación» con un rol que lleva `label:tasks`.
  await giveRole(await createRole('Responsable', ['label:tasks']), eje, ana.id);
});

describe('label:tasks: gestionar las tareas de la etiqueta', () => {
  it('quien cuida la etiqueta crea tareas sin asignar y para otra persona, en esa etiqueta', async () => {
    const unassigned = await send(anaToken, 'POST', '/tasks', {
      title: 'Sin dueño',
      assigneeId: null,
      labelIds: [eje.id],
    });
    expect(unassigned.status).toBe(201);
    expect(((await unassigned.json()) as Task).assigneeId).toBeNull();
    const forLuis = await send(anaToken, 'POST', '/tasks', {
      title: 'Para Luis',
      assigneeId: luis.id,
      labelIds: [eje.id],
    });
    expect(forLuis.status).toBe(201);
    expect(((await forLuis.json()) as Task).assigneeId).toBe(luis.id);
  });

  it('no vale fuera de su etiqueta: sin etiqueta o con la de otra, sigue siendo de admins', async () => {
    for (const labelIds of [[], [otro.id]]) {
      const response = await send(anaToken, 'POST', '/tasks', {
        title: 'Ajena',
        assigneeId: null,
        labelIds,
      });
      expect(response.status).toBe(403);
    }
  });

  it('un lote con la etiqueta que cuida pasa; con otra, se rechaza entero', async () => {
    const ok = await send(anaToken, 'POST', '/tasks/batch', {
      tasks: [
        { title: 'Uno', assigneeId: null, labelIds: [eje.id] },
        { title: 'Dos', assigneeId: luis.id, labelIds: [eje.id] },
      ],
    });
    expect(ok.status).toBe(201);
    const bad = await send(anaToken, 'POST', '/tasks/batch', {
      tasks: [
        { title: 'Uno', assigneeId: null, labelIds: [eje.id] },
        { title: 'Dos', assigneeId: null, labelIds: [otro.id] },
      ],
    });
    expect(bad.status).toBe(403);
  });

  it('asigna, reasigna y edita las tareas de su etiqueta aunque no las haya creado', async () => {
    const task = await adminTask([eje.id]);
    for (const patch of [
      { assigneeId: marta.id },
      { assigneeId: null },
      { title: 'Otro título' },
      { dueDate: '2026-12-22' },
      { status: 'doing' },
    ]) {
      const response = await send(
        anaToken,
        'PATCH',
        `/tasks/${task.id}`,
        patch,
      );
      expect(response.status).toBe(200);
    }
  });

  it('no toca las tareas de otra etiqueta ni las que no tienen etiqueta', async () => {
    for (const labelIds of [[otro.id], []]) {
      const task = await adminTask(labelIds);
      for (const patch of [{ assigneeId: marta.id }, { title: 'X' }]) {
        const response = await send(
          anaToken,
          'PATCH',
          `/tasks/${task.id}`,
          patch,
        );
        expect(response.status).toBe(403);
      }
    }
  });

  it('no borra: borrar sigue siendo de quien la creó o un admin', async () => {
    const task = await adminTask([eje.id]);
    expect((await send(anaToken, 'DELETE', `/tasks/${task.id}`)).status).toBe(
      403,
    );
  });

  it('un rol sin el permiso, o sin rol, no da nada', async () => {
    const task = await adminTask([eje.id]);
    const support = await createRole('Apoyo', ['label:edit', 'label:assign']);
    await giveRole(support, eje, luis.id);
    const response = await send(luisToken, 'PATCH', `/tasks/${task.id}`, {
      title: 'X',
    });
    expect(response.status).toBe(403);
    const create = await send(luisToken, 'POST', '/tasks', {
      title: 'Sin dueño',
      assigneeId: null,
      labelIds: [eje.id],
    });
    expect(create.status).toBe(403);
  });

  it('GET /tasks/managed-labels dice dónde cuida y /labels/:id lo marca', async () => {
    const managed = await authed(anaToken, '/tasks/managed-labels');
    expect(await managed.json()).toEqual([eje.id]);
    expect(
      await (await authed(luisToken, '/tasks/managed-labels')).json(),
    ).toEqual([]);
    const mine = (await (
      await authed(anaToken, `/labels/${eje.id}`)
    ).json()) as LabelDetail;
    expect(mine.canManageTasks).toBe(true);
    const other = (await (
      await authed(anaToken, `/labels/${otro.id}`)
    ).json()) as LabelDetail;
    expect(other.canManageTasks).toBe(false);
  });
});

describe('orden de la lista de tareas de una etiqueta', () => {
  const order = (token: string, labelId: string, taskIds: string[]) =>
    send(token, 'PUT', '/tasks/order', { labelId, taskIds });
  const titles = async (token: string, labelId: string) =>
    (
      (await (
        await authed(token, `/tasks?scope=team&label=${labelId}`)
      ).json()) as Task[]
    ).map((task) => task.title);

  async function threeTasks(labelIds: string[]) {
    const made: Task[] = [];
    for (const [index, title] of ['Uno', 'Dos', 'Tres'].entries()) {
      const response = await send(adminToken, 'POST', '/tasks', {
        title,
        dueDate: `2026-12-2${index}`,
        assigneeId: luis.id,
        labelIds,
      });
      made.push((await response.json()) as Task);
    }
    return made;
  }

  it('sin orden, por fecha; con orden, como lo dejó quien cuida la etiqueta', async () => {
    const [uno, dos, tres] = await threeTasks([eje.id]);
    expect(await titles(anaToken, eje.id)).toEqual(['Uno', 'Dos', 'Tres']);
    const response = await order(anaToken, eje.id, [
      tres?.id ?? '',
      uno?.id ?? '',
      dos?.id ?? '',
    ]);
    expect(response.status).toBe(204);
    expect(await titles(anaToken, eje.id)).toEqual(['Tres', 'Uno', 'Dos']);
  });

  it('una tarea sin lugar va después de las ordenadas, y las hechas siempre al fondo', async () => {
    const [uno, dos, tres] = await threeTasks([eje.id]);
    await order(anaToken, eje.id, [dos?.id ?? '', uno?.id ?? '']);
    expect(await titles(anaToken, eje.id)).toEqual(['Dos', 'Uno', 'Tres']);
    await send(adminToken, 'PATCH', `/tasks/${dos?.id}`, { done: true });
    expect(await titles(anaToken, eje.id)).toEqual(['Uno', 'Tres', 'Dos']);
    expect(tres?.title).toBe('Tres');
  });

  it('el lugar es de cada etiqueta: la misma tarea, en otro lugar en la otra lista', async () => {
    const [uno, dos] = await threeTasks([eje.id, otro.id]);
    await order(adminToken, otro.id, [dos?.id ?? '', uno?.id ?? '']);
    expect(await titles(adminToken, otro.id)).toEqual(['Dos', 'Uno', 'Tres']);
    expect(await titles(adminToken, eje.id)).toEqual(['Uno', 'Dos', 'Tres']);
  });

  it('cambiar las etiquetas de una tarea no le quita el lugar en las que conserva', async () => {
    const [uno, dos, tres] = await threeTasks([eje.id]);
    await order(anaToken, eje.id, [
      dos?.id ?? '',
      uno?.id ?? '',
      tres?.id ?? '',
    ]);
    await send(adminToken, 'PATCH', `/tasks/${uno?.id}`, {
      labelIds: [eje.id, otro.id],
    });
    expect(await titles(anaToken, eje.id)).toEqual(['Dos', 'Uno', 'Tres']);
  });

  it('solo lo hace un admin o quien cuida esa etiqueta', async () => {
    const [uno] = await threeTasks([eje.id, otro.id]);
    const ids = [uno?.id ?? ''];
    expect((await order(adminToken, eje.id, ids)).status).toBe(204);
    expect((await order(anaToken, otro.id, ids)).status).toBe(403);
    expect((await order(luisToken, eje.id, ids)).status).toBe(403);
  });

  it('rechaza tareas que no llevan la etiqueta, repetidas, y una etiqueta que no existe', async () => {
    const [uno] = await threeTasks([eje.id]);
    const [ajena] = await threeTasks([otro.id]);
    expect(
      (await order(anaToken, eje.id, [uno?.id ?? '', ajena?.id ?? ''])).status,
    ).toBe(400);
    expect(
      (await order(anaToken, eje.id, [uno?.id ?? '', uno?.id ?? ''])).status,
    ).toBe(400);
    expect((await order(anaToken, eje.id, [])).status).toBe(400);
    expect((await order(adminToken, 'no-existe', [uno?.id ?? ''])).status).toBe(
      404,
    );
  });
});
