import { env } from 'cloudflare:test';
import type { Label, Task } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

const FUTURE = '2026-12-01';

let admin: TestReviewer;
let ana: TestReviewer;
let luis: TestReviewer;
let agent: TestReviewer;
let adminToken: string;
let anaToken: string;
let luisToken: string;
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

async function createLabel(name: string, token = adminToken) {
  const response = await send(token, 'POST', '/admin/labels', { name });
  return {
    status: response.status,
    label: ((json) => ({ id: json.id, name: json.name }))(
      (await response.json()) as Label,
    ),
  };
}

async function makeTask(token: string, body: Record<string, unknown> = {}) {
  const response = await send(token, 'POST', '/tasks', {
    title: 'Hacer algo',
    dueDate: FUTURE,
    ...body,
  });
  return (await response.json()) as Task;
}

async function list(token: string, query = '') {
  const response = await authed(token, `/tasks${query}`);
  return { status: response.status, tasks: (await response.json()) as Task[] };
}

const patch = (token: string, id: string, body: Record<string, unknown>) =>
  send(token, 'PATCH', `/tasks/${id}`, body);

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  luis = await createReviewer('Luis');
  agent = await createReviewer('Claude', { isAgent: true });
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
  agentToken = await tokenFor(agent);
});

describe('estado de la tarea', () => {
  it('una tarea nueva está por hacer y sin etiqueta', async () => {
    const task = await makeTask(anaToken);
    expect(task).toMatchObject({ status: 'todo', doneAt: null, labels: [] });
  });

  it('se puede crear en curso, o ya hecha (con su fecha de cierre)', async () => {
    const doing = await makeTask(anaToken, { status: 'doing' });
    expect(doing).toMatchObject({ status: 'doing', doneAt: null });
    const done = await makeTask(anaToken, { status: 'done' });
    expect(done.status).toBe('done');
    expect(done.doneAt).not.toBeNull();
  });

  it('el estado y la fecha de cierre van juntos: done ⇔ hay fecha', async () => {
    const task = await makeTask(anaToken);
    const states: [Record<string, unknown>, string, boolean][] = [
      [{ status: 'doing' }, 'doing', false],
      [{ status: 'done' }, 'done', true],
      [{ status: 'todo' }, 'todo', false],
      [{ done: true }, 'done', true],
      [{ done: false }, 'todo', false],
    ];
    for (const [body, status, hasDoneAt] of states) {
      const changed = (await (
        await patch(anaToken, task.id, body)
      ).json()) as Task;
      expect(changed.status, JSON.stringify(body)).toBe(status);
      expect(changed.doneAt !== null, JSON.stringify(body)).toBe(hasDoneAt);
    }
  });

  it('marcar hecha una tarea que ya lo estaba no mueve su fecha de cierre', async () => {
    const task = await makeTask(anaToken);
    const first = (await (
      await patch(anaToken, task.id, { status: 'done' })
    ).json()) as Task;
    await env.DB.prepare('UPDATE tasks SET done_at = ? WHERE id = ?')
      .bind('2026-11-01T00:00:00.000Z', task.id)
      .run();
    const again = (await (
      await patch(anaToken, task.id, { status: 'done' })
    ).json()) as Task;
    expect(first.doneAt).not.toBeNull();
    expect(again.doneAt).toBe('2026-11-01T00:00:00.000Z');
  });

  it('«done» y «status» que no coinciden, o un estado desconocido, se rechazan', async () => {
    const task = await makeTask(anaToken);
    expect(
      (await patch(anaToken, task.id, { done: true, status: 'todo' })).status,
    ).toBe(400);
    expect((await patch(anaToken, task.id, { status: 'blocked' })).status).toBe(
      400,
    );
    expect(
      (
        await send(anaToken, 'POST', '/tasks', {
          title: 'x',
          dueDate: FUTURE,
          status: 'blocked',
        })
      ).status,
    ).toBe(400);
  });

  it('el estado lo cambia quien la tiene (o un admin), igual que done', async () => {
    const task = await makeTask(adminToken, { assigneeId: luis.id });
    expect((await patch(anaToken, task.id, { status: 'doing' })).status).toBe(
      403,
    );
    // quien la creó, y no la tiene, tampoco
    const bySomeone = await makeTask(adminToken, { assigneeId: luis.id });
    expect(
      (await patch(luisToken, bySomeone.id, { status: 'doing' })).status,
    ).toBe(200);
    expect((await patch(adminToken, task.id, { status: 'doing' })).status).toBe(
      200,
    );
  });
});

describe('el catálogo de etiquetas: administrarlo', () => {
  it('un admin crea, renombra y borra; todas las personas las ven', async () => {
    const { status, label } = await createLabel('Línea uno');
    expect(status).toBe(201);
    expect(label.name).toBe('Línea uno');

    const renamed = await send(
      adminToken,
      'PATCH',
      `/admin/labels/${label.id}`,
      {
        name: 'Línea 1',
      },
    );
    expect(renamed.status).toBe(200);

    for (const token of [anaToken, agentToken, adminToken]) {
      const seen = (await (await authed(token, '/labels')).json()) as Label[];
      expect(seen).toEqual([
        {
          id: label.id,
          name: 'Línea 1',
          groupId: null,
          description: null,
          icon: null,
          color: null,
        },
      ]);
    }

    expect(
      (await send(adminToken, 'DELETE', `/admin/labels/${label.id}`)).status,
    ).toBe(204);
    expect(
      (await (await authed(anaToken, '/labels')).json()) as Label[],
    ).toEqual([]);
  });

  it('una persona o el agente no las crean, renombran ni borran', async () => {
    const { label } = await createLabel('Una');
    for (const token of [anaToken, agentToken]) {
      expect((await createLabel('Otra', token)).status).toBe(403);
      expect(
        (
          await send(token, 'PATCH', `/admin/labels/${label.id}`, {
            name: 'X',
          })
        ).status,
      ).toBe(403);
      expect(
        (await send(token, 'DELETE', `/admin/labels/${label.id}`)).status,
      ).toBe(403);
    }
    expect(
      (await (await authed(anaToken, '/labels')).json()) as Label[],
    ).toHaveLength(1);
  });

  it('no repite el nombre, sin distinguir mayúsculas ni acentos', async () => {
    const { label } = await createLabel('Educación');
    expect((await createLabel('educacion')).status).toBe(409);
    expect((await createLabel('EDUCACIÓN')).status).toBe(409);
    const other = await createLabel('Salud');
    expect(
      (
        await send(adminToken, 'PATCH', `/admin/labels/${other.label.id}`, {
          name: 'educación',
        })
      ).status,
    ).toBe(409);
    // renombrar a su propio nombre con otra capitalización sí se puede
    expect(
      (
        await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
          name: 'EDUCACIÓN',
        })
      ).status,
    ).toBe(200);
  });

  it('rechaza un nombre vacío o muy largo, y una etiqueta que no existe', async () => {
    expect((await createLabel('   ')).status).toBe(400);
    expect((await createLabel('x'.repeat(41))).status).toBe(400);
    expect(
      (
        await send(adminToken, 'PATCH', '/admin/labels/nada', {
          name: 'A',
        })
      ).status,
    ).toBe(404);
    expect(
      (await send(adminToken, 'DELETE', '/admin/labels/nada')).status,
    ).toBe(404);
  });

  it('borrar una etiqueta en uso suelta sus tareas, no las borra', async () => {
    const { label } = await createLabel('Temporal');
    const task = await makeTask(anaToken, { labelIds: [label.id] });
    expect(task.labels).toEqual([label]);
    await send(adminToken, 'DELETE', `/admin/labels/${label.id}`);
    const { tasks } = await list(anaToken);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ id: task.id, labels: [] });
  });
});

describe('etiquetas en las tareas', () => {
  it('se eligen al crear y al editar; null la quita; una que no existe se rechaza', async () => {
    const { label } = await createLabel('Una');
    const task = await makeTask(anaToken, { labelIds: [label.id] });
    expect(task.labels).toEqual([label]);

    const cleared = (await (
      await patch(anaToken, task.id, { labelIds: [] })
    ).json()) as Task;
    expect(cleared.labels).toEqual([]);
    const set = (await (
      await patch(anaToken, task.id, { labelIds: [label.id] })
    ).json()) as Task;
    expect(set.labels).toEqual([label]);

    expect(
      (await patch(anaToken, task.id, { labelIds: ['nada'] })).status,
    ).toBe(400);
    expect(
      (
        await send(anaToken, 'POST', '/tasks', {
          title: 'x',
          dueDate: FUTURE,
          labelIds: ['nada'],
        })
      ).status,
    ).toBe(400);
  });

  it('un renombre se ve en las tareas', async () => {
    const { label } = await createLabel('Vieja');
    await makeTask(anaToken, { labelIds: [label.id] });
    await send(adminToken, 'PATCH', `/admin/labels/${label.id}`, {
      name: 'Nueva',
    });
    expect((await list(anaToken)).tasks[0]?.labels[0]?.name).toBe('Nueva');
  });

  it('cambiar la etiqueta es de quien creó la tarea o un admin, no de quien solo la tiene', async () => {
    const { label } = await createLabel('Una');
    const task = await makeTask(adminToken, { assigneeId: luis.id });
    expect(
      (await patch(luisToken, task.id, { labelIds: [label.id] })).status,
    ).toBe(403);
    expect(
      (await patch(adminToken, task.id, { labelIds: [label.id] })).status,
    ).toBe(200);
  });

  it('un lote valida la etiqueta de cada tarea', async () => {
    const { label } = await createLabel('Una');
    const ok = await send(anaToken, 'POST', '/tasks/batch', {
      tasks: [
        { title: 'a', dueDate: FUTURE, labelIds: [label.id], status: 'doing' },
      ],
    });
    expect(ok.status).toBe(201);
    expect(((await ok.json()) as Task[])[0]).toMatchObject({
      labels: [label],
      status: 'doing',
    });
    const bad = await send(anaToken, 'POST', '/tasks/batch', {
      tasks: [
        { title: 'a', dueDate: FUTURE },
        { title: 'b', dueDate: FUTURE, labelIds: ['nada'] },
      ],
    });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { details: string[] }).details[0]).toMatch(
      /Tarea 2/,
    );
  });
});

describe('filtros por etiqueta y estado', () => {
  async function seed() {
    const a = await createLabel('A');
    const b = await createLabel('B');
    const one = await makeTask(anaToken, {
      title: 'uno',
      labelIds: [a.label.id],
    });
    const two = await makeTask(anaToken, {
      title: 'dos',
      labelIds: [b.label.id],
      status: 'doing',
    });
    const three = await makeTask(anaToken, {
      title: 'tres',
      labelIds: [a.label.id],
      status: 'doing',
    });
    const four = await makeTask(luisToken, {
      title: 'cuatro',
      labelIds: [a.label.id],
    });
    return { a, b, one, two, three, four };
  }
  const titles = (tasks: Task[]) => tasks.map((task) => task.title).sort();

  it('por etiqueta, por estado (uno o varios) y las dos juntas, sobre mis tareas', async () => {
    const { a } = await seed();
    expect(
      titles((await list(anaToken, `?label=${a.label.id}`)).tasks),
    ).toEqual(['tres', 'uno']);
    expect(titles((await list(anaToken, '?status=doing')).tasks)).toEqual([
      'dos',
      'tres',
    ]);
    expect(titles((await list(anaToken, '?status=todo,doing')).tasks)).toEqual([
      'dos',
      'tres',
      'uno',
    ]);
    expect(
      titles((await list(anaToken, `?label=${a.label.id}&status=doing`)).tasks),
    ).toEqual(['tres']);
  });

  it('se combinan con el equipo, con todas y con un documento', async () => {
    const { a } = await seed();
    expect(
      titles((await list(anaToken, `?scope=team&label=${a.label.id}`)).tasks),
    ).toEqual(['cuatro', 'tres', 'uno']);
    expect(
      titles((await list(adminToken, '?scope=all&status=todo')).tasks),
    ).toEqual(['cuatro', 'uno']);
  });

  it('un estado o una etiqueta con forma inválida se rechazan', async () => {
    expect((await list(anaToken, '?status=nope')).status).toBe(400);
    expect((await list(anaToken, '?status=todo,nope')).status).toBe(400);
    expect((await list(anaToken, '?label=No%20Valida')).status).toBe(400);
  });
});

describe('vista del equipo', () => {
  it('cualquier persona con PIN ve las tareas de todas; «mías» sigue siendo solo las suyas', async () => {
    await makeTask(anaToken, { title: 'de Ana' });
    await makeTask(luisToken, { title: 'de Luis' });
    const team = await list(luisToken, '?scope=team');
    expect(team.tasks.map((task) => task.title).sort()).toEqual([
      'de Ana',
      'de Luis',
    ]);
    expect((await list(luisToken)).tasks.map((task) => task.title)).toEqual([
      'de Luis',
    ]);
  });

  it('es de solo lectura: ver una tarea ajena no deja cambiarla', async () => {
    const task = await makeTask(anaToken);
    const seen = (await list(luisToken, '?scope=team')).tasks;
    expect(seen.map((item) => item.id)).toContain(task.id);
    expect((await patch(luisToken, task.id, { status: 'doing' })).status).toBe(
      403,
    );
    expect((await patch(luisToken, task.id, { title: 'x' })).status).toBe(403);
    expect((await send(luisToken, 'DELETE', `/tasks/${task.id}`)).status).toBe(
      403,
    );
  });

  it('«todas» sigue siendo de quien puede asignar; sin sesión no se ve nada', async () => {
    expect((await list(luisToken, '?scope=all')).status).toBe(403);
    expect((await list(adminToken, '?scope=all')).status).toBe(200);
    expect((await list(luisToken, '?scope=otra')).status).toBe(400);
    expect((await authed('', '/tasks?scope=team')).status).toBe(401);
  });
});
