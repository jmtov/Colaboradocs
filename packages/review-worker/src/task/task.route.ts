import {
  can,
  canDeleteTask,
  canManageTask,
  canSeeTask,
  validateNewTask,
  validateNewTasks,
  validateTaskPatch,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { missingLabelIds } from '@/shared/label.queries';
import {
  deleteTask,
  documentExists,
  findTask,
  findTasks,
  insertTask,
  insertTasks,
  isActiveReviewer,
  listAssignablePeople,
  listTasks,
  updateTask,
} from '@/task/task.queries';
import { newTaskLookups, parseTaskFilter, resolveNewTask } from './task.utils';

export const tasksRoute = new Hono<AppEnv>()
  .use('/tasks', requireReviewer)
  .use('/tasks/*', requireReviewer)

  // Las personas a quienes se puede asignar (para el selector de admins).
  .get('/tasks/people', async (c) =>
    c.json(await listAssignablePeople(c.env.DB)),
  )

  // Por defecto, las mías. `?scope=team`: las de todas las personas, para verlas (cambiarlas
  // sigue como siempre). `?scope=all` también trae todas y es de quien puede asignar. `?document=<id>`
  // trae las de ese documento, de todas las personas. `?label=<id>` y `?status=todo,doing`
  // filtran y se combinan con lo anterior. Lo que devuelve pasa por `canSeeTask`.
  .get('/tasks', async (c) => {
    const reviewer = c.get('reviewer');
    const parsed = parseTaskFilter(c.req.query());
    if (!parsed.ok) return errorResponse(c, 'invalid_request', parsed.details);
    const filter = parsed.filter;
    const visible = async (assigneeId?: string) =>
      (await listTasks(c.env.DB, { ...filter, assigneeId })).filter((task) =>
        canSeeTask(reviewer, task),
      );
    if (filter.documentId !== undefined) return c.json(await visible());
    const scope = c.req.query('scope') ?? 'mine';
    if (scope === 'all') {
      if (!can(reviewer, 'tasks:assign')) return errorResponse(c, 'forbidden');
      return c.json(await visible());
    }
    if (scope === 'team') return c.json(await visible());
    if (scope !== 'mine') return errorResponse(c, 'invalid_request');
    return c.json(await visible(reviewer.id));
  })

  .post('/tasks', async (c) => {
    const reviewer = c.get('reviewer');
    const checked = validateNewTask(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const resolved = await resolveNewTask(c.env.DB, reviewer, checked.value);
    if (!resolved.ok) return errorResponse(c, resolved.code, resolved.details);
    const id = crypto.randomUUID();
    await insertTask(
      c.env.DB,
      resolved.task,
      reviewer.id,
      id,
      new Date().toISOString(),
    );
    return c.json(await findTask(c.env.DB, id), 201);
  })

  // Un lote `{ tasks: [...] }`, con las mismas reglas que una sola. Todo o nada: si una falla
  // no se crea ninguna, y el error dice cuál. Responde con las tareas creadas, en el mismo orden.
  .post('/tasks/batch', async (c) => {
    const reviewer = c.get('reviewer');
    const checked = validateNewTasks(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const lookups = newTaskLookups();
    const tasks = [];
    const errors: string[] = [];
    for (const [index, input] of checked.value.entries()) {
      const resolved = await resolveNewTask(c.env.DB, reviewer, input, lookups);
      if (resolved.ok) tasks.push(resolved.task);
      else if (resolved.code === 'forbidden') {
        return errorResponse(c, 'forbidden');
      } else {
        for (const detail of resolved.details ?? []) {
          errors.push(`Tarea ${index + 1}: ${detail}`);
        }
      }
    }
    if (errors.length > 0) return errorResponse(c, 'invalid_request', errors);
    const ids = await insertTasks(
      c.env.DB,
      tasks,
      reviewer.id,
      new Date().toISOString(),
    );
    return c.json(await findTasks(c.env.DB, ids), 201);
  })

  // Quién cambia qué lo decide `canManageTask` (review-core): el estado, quien la tiene; título,
  // fecha, documento y etiqueta, quien la creó; pasarla a otra persona, solo admins. Un admin, todo.
  .patch('/tasks/:id', async (c) => {
    const reviewer = c.get('reviewer');
    const task = await findTask(c.env.DB, c.req.param('id'));
    if (!task) return errorResponse(c, 'not_found');
    const checked = validateTaskPatch(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const patch = checked.value;
    if (!canManageTask(reviewer, task, patch)) {
      return errorResponse(c, 'forbidden');
    }
    if (
      typeof patch.assigneeId === 'string' &&
      !(await isActiveReviewer(c.env.DB, patch.assigneeId))
    ) {
      return errorResponse(c, 'invalid_request', [
        'Esa persona no existe o ya no tiene acceso.',
      ]);
    }
    const documentId =
      patch.documentId !== undefined ? patch.documentId : task.documentId;
    if (patch.blockId && !documentId) {
      return errorResponse(c, 'invalid_request', [
        'Un bloque necesita su documento.',
      ]);
    }
    if (
      patch.documentId &&
      !(await documentExists(c.env.DB, patch.documentId))
    ) {
      return errorResponse(c, 'invalid_request', ['Ese documento no existe.']);
    }
    if (
      patch.labelIds &&
      (await missingLabelIds(c.env.DB, patch.labelIds)).length > 0
    ) {
      return errorResponse(c, 'invalid_request', [
        'Alguna etiqueta no existe.',
      ]);
    }
    await updateTask(
      c.env.DB,
      task.id,
      patch,
      new Date().toISOString(),
      reviewer.id,
      task,
    );
    return c.json(await findTask(c.env.DB, task.id));
  })

  .delete('/tasks/:id', async (c) => {
    const reviewer = c.get('reviewer');
    const task = await findTask(c.env.DB, c.req.param('id'));
    if (!task) return errorResponse(c, 'not_found');
    if (!canDeleteTask(reviewer, task)) return errorResponse(c, 'forbidden');
    await deleteTask(c.env.DB, task, reviewer.id, new Date().toISOString());
    return c.body(null, 204);
  });
