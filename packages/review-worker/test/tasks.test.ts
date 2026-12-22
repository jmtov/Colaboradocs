import { env } from 'cloudflare:test';
import type { Task } from '@colaboradocs/review-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findTask, updateTask } from '@/task/task.queries';
import {
  api,
  authed,
  createReviewer,
  expectFullTimestamps,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

const FUTURE = '2026-12-01';

let admin: TestReviewer;
let ana: TestReviewer;
let luis: TestReviewer;
let adminToken: string;
let anaToken: string;
let luisToken: string;

function createTask(token: string, body: Record<string, unknown>) {
  return authed(token, '/tasks', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Escribir a Abejorral',
      dueDate: FUTURE,
      ...body,
    }),
  });
}

async function list(token: string, query = '') {
  const response = await authed(token, `/tasks${query}`);
  return { status: response.status, tasks: (await response.json()) as Task[] };
}

afterEach(expectFullTimestamps);

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana', { municipality: 'La Ceja' });
  luis = await createReviewer('Luis');
  adminToken = await tokenFor(admin);
  anaToken = await tokenFor(ana);
  luisToken = await tokenFor(luis);
});

async function putDocument(id: string) {
  await authed(adminToken, `/admin/documents/${id}`, {
    method: 'PUT',
    body: JSON.stringify({
      id,
      title: `Documento ${id}`,
      version: '0.1',
      updated: '2026-11-10',
      sources: [],
      sections: [
        {
          id: 'a',
          num: '1',
          title: 'A',
          status: 'borrador',
          html: '<p>Hola</p>',
        },
      ],
    }),
  });
}

function createBatch(token: string, tasks: unknown) {
  return authed(token, '/tasks/batch', {
    method: 'POST',
    body: JSON.stringify({ tasks }),
  });
}

describe('crear un lote de tareas', () => {
  it('crea todas, en orden, con las mismas reglas que una sola', async () => {
    const response = await createBatch(adminToken, [
      { title: 'Una', dueDate: FUTURE },
      { title: 'Dos', dueDate: FUTURE, assigneeId: ana.id },
      { title: 'Tres', dueDate: FUTURE, assigneeId: ana.id },
    ]);
    expect(response.status).toBe(201);
    const created = (await response.json()) as Task[];
    expect(created.map((t) => t.title)).toEqual(['Una', 'Dos', 'Tres']);
    expect(created.map((t) => t.assigneeId)).toEqual([
      admin.id,
      ana.id,
      ana.id,
    ]);
    expect((await list(anaToken)).tasks).toHaveLength(2);
  });

  it('todo o nada: un error rechaza el lote y dice qué tarea es', async () => {
    const response = await createBatch(adminToken, [
      { title: 'Buena', dueDate: FUTURE },
      { title: '', dueDate: FUTURE },
      { title: 'Mala', dueDate: FUTURE, assigneeId: 'nadie' },
    ]);
    expect(response.status).toBe(400);
    const body = (await response.json()) as { details: string[] };
    expect(body.details.join(' ')).toContain('Tarea 2');
    const none = await createBatch(adminToken, [
      { title: 'Buena', dueDate: FUTURE },
      { title: 'Mala', dueDate: FUTURE, assigneeId: 'nadie' },
    ]);
    expect(none.status).toBe(400);
    expect((await list(adminToken, '?scope=all')).tasks).toHaveLength(0);
  });

  it('asignar a otra persona sigue siendo de admins: sin permiso, no entra ninguna', async () => {
    const response = await createBatch(anaToken, [
      { title: 'Mía', dueDate: FUTURE },
      { title: 'De Luis', dueDate: FUTURE, assigneeId: luis.id },
    ]);
    expect(response.status).toBe(403);
    expect((await list(anaToken)).tasks).toHaveLength(0);
  });

  it('rechaza lotes vacíos, que no son lista o pasan del máximo', async () => {
    expect((await createBatch(anaToken, [])).status).toBe(400);
    expect((await createBatch(anaToken, 'x')).status).toBe(400);
    const many = Array.from({ length: 51 }, () => ({
      title: 'T',
      dueDate: FUTURE,
    }));
    expect((await createBatch(anaToken, many)).status).toBe(400);
  });

  it('exige sesión', async () => {
    const response = await api('/tasks/batch', {
      method: 'POST',
      body: JSON.stringify({ tasks: [] }),
    });
    expect(response.status).toBe(401);
  });
});

describe('crear tareas', () => {
  it('sin asignado, la tarea es de quien la crea, con su nombre y municipio', async () => {
    const response = await createTask(anaToken, {});
    expect(response.status).toBe(201);
    const task = (await response.json()) as Task;
    expect(task).toMatchObject({
      title: 'Escribir a Abejorral',
      dueDate: FUTURE,
      assigneeName: 'Ana',
      assigneeMunicipality: 'La Ceja',
      createdByName: 'Ana',
      doneAt: null,
      documentId: null,
    });
  });

  it('asignar a otra persona es de admins', async () => {
    expect((await createTask(anaToken, { assigneeId: luis.id })).status).toBe(
      403,
    );
    const response = await createTask(adminToken, { assigneeId: luis.id });
    expect(response.status).toBe(201);
    expect(((await response.json()) as Task).assigneeName).toBe('Luis');
    expect((await list(luisToken)).tasks).toHaveLength(1);
  });

  it('no se asigna a quien no existe', async () => {
    const response = await createTask(adminToken, { assigneeId: 'no-existe' });
    expect(response.status).toBe(400);
  });

  it('no se asigna a quien ya no tiene acceso', async () => {
    await authed(adminToken, `/admin/reviewers/${luis.id}`, {
      method: 'DELETE',
    });
    expect((await createTask(adminToken, { assigneeId: luis.id })).status).toBe(
      400,
    );
  });

  it('cuelga de un documento que existe, con su título; uno inexistente se rechaza', async () => {
    await putDocument('acta');
    const ok = await createTask(anaToken, {
      documentId: 'acta',
      blockId: 'b-uno',
    });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toMatchObject({
      documentId: 'acta',
      documentTitle: 'Documento acta',
      blockId: 'b-uno',
    });
    expect((await createTask(anaToken, { documentId: 'nada' })).status).toBe(
      400,
    );
  });

  it('rechaza título vacío, fecha mala y sesión faltante', async () => {
    expect((await createTask(anaToken, { title: ' ' })).status).toBe(400);
    expect((await createTask(anaToken, { dueDate: '2026-02-30' })).status).toBe(
      400,
    );
    const anonymous = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: 'x', dueDate: FUTURE }),
    });
    expect(anonymous.status).toBe(401);
  });
});

describe('listar tareas', () => {
  it('«mías» trae solo las propias, pendientes primero y por fecha', async () => {
    await createTask(anaToken, { title: 'Tarde', dueDate: '2026-12-20' });
    await createTask(anaToken, { title: 'Pronto', dueDate: '2026-11-21' });
    await createTask(luisToken, { title: 'De Luis' });
    const done = (await (
      await createTask(anaToken, { title: 'Hecha', dueDate: '2026-11-01' })
    ).json()) as Task;
    await authed(anaToken, `/tasks/${done.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ done: true }),
    });
    const { tasks } = await list(anaToken);
    expect(tasks.map((t) => t.title)).toEqual(['Pronto', 'Tarde', 'Hecha']);
  });

  it('por documento trae las de todas las personas; «todas» es de admins', async () => {
    await putDocument('acta');
    await createTask(anaToken, { documentId: 'acta' });
    await createTask(luisToken, { documentId: 'acta' });
    await createTask(luisToken, {});
    expect((await list(anaToken, '?document=acta')).tasks).toHaveLength(2);
    expect((await list(anaToken, '?scope=all')).status).toBe(403);
    expect((await list(adminToken, '?scope=all')).tasks).toHaveLength(3);
    expect((await list(anaToken, '?document=MAL ID')).status).toBe(400);
    expect((await list(anaToken, '?scope=otro')).status).toBe(400);
  });
});

describe('personas', () => {
  it('lista a quienes tienen acceso, por nombre, sin los revocados', async () => {
    const before = await authed(anaToken, '/tasks/people');
    const people = (await before.json()) as { id: string; name: string }[];
    expect(people.map((p) => p.name)).toEqual(['Admin', 'Ana', 'Luis']);
    await authed(adminToken, `/admin/reviewers/${luis.id}`, {
      method: 'DELETE',
    });
    const after = (await (await authed(anaToken, '/tasks/people')).json()) as {
      name: string;
    }[];
    expect(after.map((p) => p.name)).toEqual(['Admin', 'Ana']);
    expect((await api('/tasks/people')).status).toBe(401);
  });
});

describe('cambiar y borrar tareas', () => {
  async function made(token: string, body: Record<string, unknown> = {}) {
    return (await (await createTask(token, body)).json()) as Task;
  }
  const patch = (token: string, id: string, body: Record<string, unknown>) =>
    authed(token, `/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });

  it('quien la tiene la marca hecha y la reabre', async () => {
    const task = await made(anaToken);
    const done = (await (
      await patch(anaToken, task.id, { done: true })
    ).json()) as Task;
    expect(done.doneAt).not.toBeNull();
    const reopened = (await (
      await patch(anaToken, task.id, { done: false })
    ).json()) as Task;
    expect(reopened.doneAt).toBeNull();
  });

  it('otra persona no la marca hecha, pero un admin sí', async () => {
    const task = await made(anaToken);
    expect((await patch(luisToken, task.id, { done: true })).status).toBe(403);
    expect((await patch(adminToken, task.id, { done: true })).status).toBe(200);
  });

  it('el título y la fecha son de quien la creó o admins; la persona asignada sola no los cambia', async () => {
    const task = await made(adminToken, { assigneeId: luis.id });
    expect((await patch(luisToken, task.id, { title: 'Otro' })).status).toBe(
      403,
    );
    expect((await patch(luisToken, task.id, { done: true })).status).toBe(200);
    const mine = await made(anaToken);
    const changed = (await (
      await patch(anaToken, mine.id, { title: 'Nuevo', dueDate: '2026-12-15' })
    ).json()) as Task;
    expect(changed).toMatchObject({ title: 'Nuevo', dueDate: '2026-12-15' });
  });

  it('pasar la tarea a otra persona es de quien la tiene o de un admin', async () => {
    const task = await made(anaToken);
    expect(
      (await patch(luisToken, task.id, { assigneeId: admin.id })).status,
    ).toBe(403);
    const moved = (await (
      await patch(adminToken, task.id, { assigneeId: luis.id })
    ).json()) as Task;
    expect(moved.assigneeName).toBe('Luis');
  });

  it('cambios vacíos o una tarea inexistente se rechazan', async () => {
    const task = await made(anaToken);
    expect((await patch(anaToken, task.id, {})).status).toBe(400);
    expect((await patch(anaToken, 'nada', { done: true })).status).toBe(404);
  });

  it('borra quien la creó o un admin', async () => {
    const task = await made(anaToken);
    const del = (token: string, id: string) =>
      authed(token, `/tasks/${id}`, { method: 'DELETE' });
    expect((await del(luisToken, task.id)).status).toBe(403);
    expect((await del(anaToken, task.id)).status).toBe(204);
    expect((await list(anaToken)).tasks).toHaveLength(0);
    const other = await made(luisToken);
    expect((await del(adminToken, other.id)).status).toBe(204);
    expect((await del(adminToken, other.id)).status).toBe(404);
  });
});

describe('descripción', () => {
  const patch = (token: string, id: string, body: Record<string, unknown>) =>
    authed(token, `/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });

  it('se crea con texto plano y vuelve como documento y como texto', async () => {
    const response = await createTask(anaToken, {
      description: 'Llamar\n\n- una\n- dos',
    });
    expect(response.status).toBe(201);
    const task = (await response.json()) as Task;
    expect(task.description?.content.map((block) => block.type)).toEqual([
      'paragraph',
      'bulletList',
    ]);
    expect(task.descriptionText).toBe('Llamar\n\n- una\n- dos');
    const listed = (await list(anaToken)).tasks[0];
    expect(listed?.descriptionText).toBe(task.descriptionText);
  });

  it('sin descripción sale null y texto vacío', async () => {
    const task = (await (await createTask(anaToken, {})).json()) as Task;
    expect(task.description).toBeNull();
    expect(task.descriptionText).toBe('');
  });

  it('se cambia y se quita con null; quien solo la tiene asignada no puede', async () => {
    const task = (await (
      await createTask(adminToken, { assigneeId: luis.id })
    ).json()) as Task;
    expect((await patch(luisToken, task.id, { description: 'x' })).status).toBe(
      403,
    );
    const changed = await patch(adminToken, task.id, {
      description: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Nuevo', marks: [{ type: 'bold' }] },
            ],
          },
        ],
      },
    });
    expect(changed.status).toBe(200);
    expect(((await changed.json()) as Task).descriptionText).toBe('Nuevo');
    const removed = await patch(adminToken, task.id, { description: null });
    expect(((await removed.json()) as Task).description).toBeNull();
  });

  it('rechaza formato no admitido y enlaces peligrosos, y no guarda nada', async () => {
    const task = (await (await createTask(anaToken, {})).json()) as Task;
    const link = (href: string) => ({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'x',
              marks: [{ type: 'link', attrs: { href } }],
            },
          ],
        },
      ],
    });
    expect(
      (
        await patch(anaToken, task.id, {
          description: link('javascript:alert(1)'),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await patch(anaToken, task.id, {
          description: {
            type: 'doc',
            content: [{ type: 'heading', content: [] }],
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (await createTask(anaToken, { description: link('data:x') })).status,
    ).toBe(400);
    expect((await list(anaToken)).tasks[0]?.description).toBeNull();
  });

  it('acepta encabezados (nivel 3 y 4) y los devuelve también en el texto plano', async () => {
    const task = (await (
      await createTask(anaToken, {
        description: '### Criterio de aceptación\n\n- pasa la prueba',
      })
    ).json()) as Task;
    expect(task.description?.content[0]).toMatchObject({
      type: 'heading',
      attrs: { level: 3 },
    });
    expect(task.descriptionText).toBe(
      '### Criterio de aceptación\n\n- pasa la prueba',
    );
    const bad = await authed(anaToken, `/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        description: {
          type: 'doc',
          content: [{ type: 'heading', attrs: { level: 1 }, content: [] }],
        },
      }),
    });
    expect(bad.status).toBe(400);
  });

  it('el lote también la acepta', async () => {
    const response = await authed(anaToken, '/tasks/batch', {
      method: 'POST',
      body: JSON.stringify({
        tasks: [{ title: 'A', dueDate: FUTURE, description: 'uno' }],
      }),
    });
    expect(response.status).toBe(201);
    expect((await list(anaToken)).tasks[0]?.descriptionText).toBe('uno');
  });
});

describe('tareas sin asignado', () => {
  const patch = (token: string, id: string, body: Record<string, unknown>) =>
    authed(token, `/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });

  it('un admin la crea con assigneeId null; sale sin responsable y no está en «mías»', async () => {
    const response = await createTask(adminToken, { assigneeId: null });
    expect(response.status).toBe(201);
    const task = (await response.json()) as Task;
    expect(task.assigneeId).toBeNull();
    expect(task.assigneeName).toBeNull();
    expect((await list(adminToken)).tasks).toHaveLength(0);
    const team = await list(adminToken, '?scope=team');
    expect(team.tasks.map((item) => item.id)).toEqual([task.id]);
  });

  it('quien no es admin no puede dejarla sin asignar', async () => {
    expect((await createTask(anaToken, { assigneeId: null })).status).toBe(403);
  });

  it('el estado lo cambia quien la creó o un admin, no otra persona', async () => {
    const task = (await (
      await createTask(adminToken, { assigneeId: null })
    ).json()) as Task;
    expect((await patch(luisToken, task.id, { done: true })).status).toBe(403);
    expect((await patch(adminToken, task.id, { done: true })).status).toBe(200);
  });

  it('un admin la asigna después y también deja sin asignar una que tenía dueño', async () => {
    const task = (await (
      await createTask(adminToken, { assigneeId: null })
    ).json()) as Task;
    const assigned = await patch(adminToken, task.id, { assigneeId: luis.id });
    expect(((await assigned.json()) as Task).assigneeName).toBe('Luis');
    const freed = await patch(adminToken, task.id, { assigneeId: null });
    expect(((await freed.json()) as Task).assigneeId).toBeNull();
  });

  describe('imagen de quien tiene la tarea', () => {
    it('la tarea trae la versión de la imagen de su responsable (null si no tiene) y cambia al subir otra', async () => {
      const PNG = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1,
      ]);
      const upload = () =>
        authed(luisToken, '/me/avatar', {
          method: 'PUT',
          body: PNG,
          headers: { 'Content-Type': 'image/png' },
        });
      const made = (await (
        await createTask(adminToken, { assigneeId: luis.id })
      ).json()) as Task;
      expect(made.assigneeAvatarAt).toBeNull();
      expect((await upload()).status).toBe(204);
      const withAvatar = (await list(adminToken, '?scope=team')).tasks[0];
      expect(withAvatar?.assigneeAvatarAt).toEqual(expect.any(String));
      const free = (await (
        await createTask(adminToken, { assigneeId: null })
      ).json()) as Task;
      expect(free.assigneeAvatarAt).toBeNull();
    });
  });
});

describe('sin fecha, tomarla, reasignar e historial', () => {
  const patch = (token: string, id: string, body: Record<string, unknown>) =>
    authed(token, `/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  const events = async (taskId: string) =>
    (
      await env.DB.prepare(
        "SELECT actor_id, field, from_value, to_value FROM audit_events WHERE entity_kind = 'task' AND entity_id = ? ORDER BY rowid",
      )
        .bind(taskId)
        .all<{
          actor_id: string;
          field: string;
          from_value: string | null;
          to_value: string | null;
        }>()
    ).results;

  it('se crea sin fecha, sale al final y se le puede poner o quitar la fecha', async () => {
    const undated = (await (
      await createTask(anaToken, { dueDate: undefined, title: 'Sin fecha' })
    ).json()) as Task;
    expect(undated.dueDate).toBeNull();
    await createTask(anaToken, { title: 'Con fecha' });
    expect((await list(anaToken)).tasks.map((t) => t.title)).toEqual([
      'Con fecha',
      'Sin fecha',
    ]);
    const dated = await patch(anaToken, undated.id, { dueDate: FUTURE });
    expect(((await dated.json()) as Task).dueDate).toBe(FUTURE);
    const cleared = await patch(anaToken, undated.id, { dueDate: null });
    expect(((await cleared.json()) as Task).dueDate).toBeNull();
  });

  it('cualquiera toma una tarea sin asignado; no puede pasarla a otra persona si no la tiene', async () => {
    const task = (await (
      await createTask(adminToken, { assigneeId: null })
    ).json()) as Task;
    expect(
      (await patch(luisToken, task.id, { assigneeId: ana.id })).status,
    ).toBe(403);
    const taken = await patch(luisToken, task.id, { assigneeId: luis.id });
    expect(taken.status).toBe(200);
    expect(((await taken.json()) as Task).assigneeId).toBe(luis.id);
    // Ahora la tiene Luis: la puede pasar a Ana; Ana ya no la mueve a un tercero.
    expect(
      (await patch(luisToken, task.id, { assigneeId: ana.id })).status,
    ).toBe(200);
    expect(
      (await patch(luisToken, task.id, { assigneeId: luis.id })).status,
    ).toBe(200);
    expect(
      (await patch(anaToken, task.id, { assigneeId: ana.id })).status,
    ).toBe(200);
  });

  it('cada cambio queda en el historial, con quién lo hizo, y lo que no cambia no', async () => {
    const task = (await (await createTask(anaToken, {})).json()) as Task;
    await patch(adminToken, task.id, {
      assigneeId: luis.id,
      title: task.title,
    });
    await patch(luisToken, task.id, { status: 'doing' });
    await patch(luisToken, task.id, { assigneeId: ana.id });
    const log = await events(task.id);
    expect(log.map((e) => [e.field, e.actor_id])).toEqual([
      ['created', ana.id],
      ['assigneeId', admin.id],
      ['status', luis.id],
      ['assigneeId', luis.id],
    ]);
    expect(log[3]).toMatchObject({ from_value: luis.id, to_value: ana.id });
  });

  it('un cambio rechazado no deja rastro; borrar la tarea deja su historial', async () => {
    const task = (await (await createTask(anaToken, {})).json()) as Task;
    await patch(luisToken, task.id, { title: 'Otro' });
    expect((await events(task.id)).map((e) => e.field)).toEqual(['created']);
    await authed(anaToken, `/tasks/${task.id}`, { method: 'DELETE' });
    expect((await events(task.id)).map((e) => e.field)).toEqual([
      'created',
      'deleted',
    ]);
  });
});

describe('versión de la tarea y cambios con expectedVersion', () => {
  async function made(token: string, body: Record<string, unknown> = {}) {
    return (await (await createTask(token, body)).json()) as Task;
  }
  const patch = (token: string, id: string, body: Record<string, unknown>) =>
    authed(token, `/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });

  it('una tarea nueva empieza en la versión 1 y cada cambio la sube', async () => {
    const task = await made(anaToken);
    expect(task.version).toBe(1);
    const first = (await (
      await patch(anaToken, task.id, { done: true })
    ).json()) as Task;
    expect(first.version).toBe(2);
    const second = (await (
      await patch(anaToken, task.id, { done: false })
    ).json()) as Task;
    expect(second.version).toBe(3);
  });

  it('un cambio que solo toca las etiquetas también sube la versión', async () => {
    const response = await authed(adminToken, '/admin/labels', {
      method: 'POST',
      body: JSON.stringify({ name: 'Salud' }),
    });
    const label = (await response.json()) as { id: string };
    const task = await made(adminToken);
    const changed = (await (
      await patch(adminToken, task.id, { labelIds: [label.id] })
    ).json()) as Task;
    expect(changed.version).toBe(2);
  });

  it('sin expectedVersion el último gana, como siempre', async () => {
    const task = await made(adminToken);
    await patch(adminToken, task.id, { title: 'Uno' });
    const last = (await (
      await patch(adminToken, task.id, { title: 'Dos' })
    ).json()) as Task;
    expect(last.title).toBe('Dos');
    expect(last.version).toBe(3);
  });

  it('con la versión vigente se aplica y devuelve la siguiente', async () => {
    const task = await made(adminToken);
    const response = await patch(adminToken, task.id, {
      title: 'Nuevo',
      expectedVersion: 1,
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as Task).version).toBe(2);
  });

  it('con una versión vieja responde 409 con la tarea vigente y no cambia nada', async () => {
    const task = await made(adminToken);
    await patch(adminToken, task.id, { title: 'De otra persona' });
    const response = await patch(adminToken, task.id, {
      title: 'Mío, sin red',
      expectedVersion: 1,
    });
    expect(response.status).toBe(409);
    const body = (await response.json()) as {
      error: string;
      current: Task;
    };
    expect(body.error).toBe('conflict');
    expect(body.current).toMatchObject({
      title: 'De otra persona',
      version: 2,
    });
    const after = await list(adminToken, '?scope=team');
    const stored = after.tasks.find((item) => item.id === task.id);
    expect(stored).toMatchObject({ title: 'De otra persona', version: 2 });
    // Un rechazo no deja rastro en el historial.
    const written = await env.DB.prepare(
      "SELECT to_value FROM audit_events WHERE entity_kind = 'task' AND entity_id = ? AND field = 'title'",
    )
      .bind(task.id)
      .all<{ to_value: string | null }>();
    expect(written.results.map((row) => row.to_value)).toEqual([
      'De otra persona',
    ]);
  });

  it('el 409 dice quién tocó la tarea por última vez y cuándo', async () => {
    const task = await made(adminToken);
    await patch(adminToken, task.id, { title: 'De otra persona' });
    const response = await patch(adminToken, task.id, {
      title: 'Mío, sin red',
      expectedVersion: 1,
    });
    const body = (await response.json()) as {
      current: { lastChange: { by: string | null; at: string } | null };
    };
    const written = await env.DB.prepare(
      `SELECT a.at, r.name FROM audit_events a JOIN reviewers r ON r.id = a.actor_id
       WHERE a.entity_kind = 'task' AND a.entity_id = ? AND a.field = 'title'`,
    )
      .bind(task.id)
      .first<{ at: string; name: string }>();
    expect(written?.name).toBeTruthy();
    expect(body.current.lastChange).toEqual({
      by: written?.name,
      at: written?.at,
    });
  });

  it('una versión vieja con solo etiquetas tampoco se aplica', async () => {
    const response = await authed(adminToken, '/admin/labels', {
      method: 'POST',
      body: JSON.stringify({ name: 'Salud' }),
    });
    const label = (await response.json()) as { id: string };
    const task = await made(adminToken);
    await patch(adminToken, task.id, { title: 'Otro cambio' });
    const stale = await patch(adminToken, task.id, {
      labelIds: [label.id],
      expectedVersion: 1,
    });
    expect(stale.status).toBe(409);
    const stored = (await list(adminToken, '?scope=team')).tasks.find(
      (item) => item.id === task.id,
    );
    expect(stored?.labels).toEqual([]);
  });

  it('los permisos van antes que el conflicto: quien no puede cambiarla no ve cómo está', async () => {
    const task = await made(anaToken);
    await patch(anaToken, task.id, { done: true });
    const response = await patch(luisToken, task.id, {
      done: false,
      expectedVersion: 1,
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden' });
  });

  it('expectedVersion tiene que ser un entero desde 1', async () => {
    const task = await made(adminToken);
    for (const expectedVersion of [0, -1, 1.5, '1', null]) {
      const response = await patch(adminToken, task.id, {
        title: 'X',
        expectedVersion,
      });
      expect(response.status).toBe(400);
    }
  });

  it('la comprobación y el cambio son una sola sentencia: con la versión ya vieja, no se aplica ni queda en el historial', async () => {
    const task = await made(adminToken);
    const before = (await findTask(env.DB, task.id)) as Task;
    const now = '2026-12-12T00:00:00.000Z';
    // Otra persona cambia la tarea entre que se comprobó la versión y se escribe.
    expect(
      await updateTask(env.DB, task.id, { title: 'A' }, now, admin.id, before),
    ).toBe(true);
    const applied = await updateTask(
      env.DB,
      task.id,
      { title: 'B' },
      now,
      admin.id,
      before,
      1,
    );
    expect(applied).toBe(false);
    expect(((await findTask(env.DB, task.id)) as Task).title).toBe('A');
    const written = await env.DB.prepare(
      "SELECT to_value FROM audit_events WHERE entity_kind = 'task' AND entity_id = ? AND field = 'title'",
    )
      .bind(task.id)
      .all<{ to_value: string | null }>();
    expect(written.results.map((row) => row.to_value)).toEqual(['A']);
  });

  it('dos cambios con la misma versión: uno entra y el otro recibe 409', async () => {
    const task = await made(adminToken);
    const [first, second] = await Promise.all([
      patch(adminToken, task.id, { title: 'A', expectedVersion: 1 }),
      patch(adminToken, task.id, { title: 'B', expectedVersion: 1 }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
  });
});
