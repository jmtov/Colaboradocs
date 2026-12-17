import {
  can,
  canDeleteTask,
  canManageTask,
  canOnLabel,
  canSeeTask,
  type Reviewer,
  readExpectedVersion,
  type TaskViewer,
  validateNewTask,
  validateNewTasks,
  validateTaskComment,
  validateTaskOrder,
  validateTaskPatch,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { setCommentResolved } from '@/shared/comment.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { idempotent } from '@/shared/idempotency.middleware';
import { findLabel, missingLabelIds } from '@/shared/label.queries';
import {
  labelPermissionsFor,
  managedLabelIdsFor,
} from '@/shared/label-role.queries';
import { emitLive } from '@/shared/live.utils';
import {
  deleteTask,
  deleteTaskComment,
  documentExists,
  findLastTaskChange,
  findTask,
  findTaskComment,
  findTasks,
  insertTask,
  insertTaskComment,
  insertTasks,
  isActiveReviewer,
  listAssignablePeople,
  listTaskComments,
  listTasks,
  setTaskOrder,
  taskIdsWithLabel,
  updateTask,
  updateTaskComment,
} from '@/task/task.queries';
import { newTaskLookups, parseTaskFilter, resolveNewTask } from './task.utils';

/** La persona con las etiquetas que cuida (`label:tasks`), que es lo que `review-core` necesita para decidir sobre tareas. */
async function viewerOf(
  db: D1Database,
  reviewer: Reviewer,
): Promise<TaskViewer> {
  return {
    ...reviewer,
    managedLabelIds: await managedLabelIdsFor(db, reviewer.id),
  };
}

const TASKS_CHANGED = { type: 'tasks', documentId: '' } as const;

export const tasksRoute = new Hono<AppEnv>()
  .use('/tasks', requireReviewer)
  .use('/tasks/*', requireReviewer)

  // Las personas a quienes se puede asignar (para el selector de admins).
  .get('/tasks/people', async (c) =>
    c.json(await listAssignablePeople(c.env.DB)),
  )

  // Las etiquetas donde quien pregunta cuida las tareas (`label:tasks`): la web las usa para mostrar qué puede hacer.
  .get('/tasks/managed-labels', async (c) =>
    c.json(await managedLabelIdsFor(c.env.DB, c.get('reviewer').id)),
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

  // Reordenar la lista de tareas de una etiqueta: `{ labelId, taskIds }` en el orden pedido. Pide `label:tasks`
  // en esa etiqueta (o ser admin); cada tarea tiene que llevarla. Las que no vienen conservan su lugar.
  .put('/tasks/order', async (c) => {
    const reviewer = c.get('reviewer');
    const checked = validateTaskOrder(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { labelId, taskIds } = checked.value;
    if (!(await findLabel(c.env.DB, labelId))) {
      return errorResponse(c, 'not_found');
    }
    const held = await labelPermissionsFor(c.env.DB, labelId, reviewer.id);
    if (!canOnLabel(reviewer, 'label:tasks', held)) {
      return errorResponse(c, 'forbidden');
    }
    const inLabel = await taskIdsWithLabel(c.env.DB, labelId);
    if (!taskIds.every((id) => inLabel.has(id))) {
      return errorResponse(c, 'invalid_request', [
        'Alguna tarea no lleva esa etiqueta.',
      ]);
    }
    await setTaskOrder(c.env.DB, labelId, taskIds);
    return c.body(null, 204);
  })

  .post('/tasks', async (c) => {
    const reviewer = c.get('reviewer');
    const checked = validateNewTask(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const resolved = await resolveNewTask(
      c.env.DB,
      await viewerOf(c.env.DB, reviewer),
      checked.value,
    );
    if (!resolved.ok) return errorResponse(c, resolved.code, resolved.details);
    const id = crypto.randomUUID();
    await insertTask(
      c.env.DB,
      resolved.task,
      reviewer.id,
      id,
      new Date().toISOString(),
    );
    emitLive(c, TASKS_CHANGED);
    return c.json(await findTask(c.env.DB, id), 201);
  })

  // Un lote `{ tasks: [...] }`, con las mismas reglas que una sola. Todo o nada: si una falla
  // no se crea ninguna, y el error dice cuál. Responde con las tareas creadas, en el mismo orden.
  .post('/tasks/batch', async (c) => {
    const reviewer = c.get('reviewer');
    const checked = validateNewTasks(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const viewer = await viewerOf(c.env.DB, reviewer);
    const lookups = newTaskLookups();
    const tasks = [];
    const errors: string[] = [];
    for (const [index, input] of checked.value.entries()) {
      const resolved = await resolveNewTask(c.env.DB, viewer, input, lookups);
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
    emitLive(c, TASKS_CHANGED);
    return c.json(await findTasks(c.env.DB, ids), 201);
  })

  // Quién cambia qué lo decide `canManageTask` (review-core): el estado, quien la tiene; título,
  // fecha, documento y etiqueta, quien la creó; pasarla a otra persona, solo admins. Un admin, todo.
  .patch('/tasks/:id', idempotent, async (c) => {
    const reviewer = c.get('reviewer');
    const task = await findTask(c.env.DB, c.req.param('id'));
    if (!task) return errorResponse(c, 'not_found');
    const body = await readJsonObject(c);
    const checked = validateTaskPatch(body);
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const expected = readExpectedVersion(body);
    if (!expected.ok)
      return errorResponse(c, 'invalid_request', expected.errors);
    const patch = checked.value;
    if (!canManageTask(await viewerOf(c.env.DB, reviewer), task, patch)) {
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
    // Con `expectedVersion`, si otra persona cambió la tarea mientras tanto: 409 con cómo está ahora.
    // Va después de los permisos: quien no puede cambiarla no se entera de su estado.
    const applied =
      expected.value === undefined || task.version === expected.value
        ? await updateTask(
            c.env.DB,
            task.id,
            patch,
            new Date().toISOString(),
            reviewer.id,
            task,
            expected.value,
          )
        : false;
    if (!applied) {
      return errorResponse(
        c,
        'conflict',
        undefined,
        // La tarea como está ahora, y quién la tocó por última vez: la persona decide con eso.
        {
          ...(await findTask(c.env.DB, task.id)),
          lastChange: await findLastTaskChange(c.env.DB, task.id),
        },
      );
    }
    emitLive(c, TASKS_CHANGED);
    return c.json(await findTask(c.env.DB, task.id));
  })

  // Los comentarios de una tarea: los ve quien ve la tarea (hoy, todas las personas) y los escribe cualquiera
  // de ellas; borrar uno es de quien lo escribió o de un admin. Sin hilos: una lista en orden de llegada.
  .get('/tasks/:id/comments', async (c) => {
    const task = await findTask(c.env.DB, c.req.param('id'));
    if (!task || !canSeeTask(c.get('reviewer'), task)) {
      return errorResponse(c, 'not_found');
    }
    return c.json(await listTaskComments(c.env.DB, task.id));
  })

  .post('/tasks/:id/comments', idempotent, async (c) => {
    const reviewer = c.get('reviewer');
    const task = await findTask(c.env.DB, c.req.param('id'));
    if (!task || !canSeeTask(reviewer, task)) {
      return errorResponse(c, 'not_found');
    }
    const body = await readJsonObject(c);
    const checked = validateTaskComment(body);
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const parentId = body?.parentId ?? null;
    if (parentId !== null) {
      const parent =
        typeof parentId === 'string'
          ? await findTaskComment(c.env.DB, parentId)
          : null;
      if (parent?.taskId !== task.id) {
        return errorResponse(c, 'invalid_request', [
          'El comentario al que respondes ya no existe.',
        ]);
      }
    }
    const id = crypto.randomUUID();
    await insertTaskComment(
      c.env.DB,
      {
        id,
        taskId: task.id,
        parentId: parentId as string | null,
        authorId: reviewer.id,
        text: checked.value.text,
      },
      new Date().toISOString(),
    );
    emitLive(c, TASKS_CHANGED);
    return c.json(await findTaskComment(c.env.DB, id), 201);
  })

  // Editar un comentario es solo de quien lo escribió (un admin puede borrarlo, no reescribirlo).
  .patch('/tasks/:id/comments/:commentId', async (c) => {
    const reviewer = c.get('reviewer');
    const comment = await findTaskComment(c.env.DB, c.req.param('commentId'));
    if (comment?.taskId !== c.req.param('id') || comment.text === null) {
      return errorResponse(c, 'not_found');
    }
    if (comment.authorId !== reviewer.id) return errorResponse(c, 'forbidden');
    const checked = validateTaskComment(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    await updateTaskComment(
      c.env.DB,
      comment.id,
      checked.value.text,
      new Date().toISOString(),
    );
    emitLive(c, TASKS_CHANGED);
    return c.json(await findTaskComment(c.env.DB, comment.id));
  })

  .delete('/tasks/:id/comments/:commentId', async (c) => {
    const reviewer = c.get('reviewer');
    const comment = await findTaskComment(c.env.DB, c.req.param('commentId'));
    if (comment?.taskId !== c.req.param('id') || comment.text === null) {
      return errorResponse(c, 'not_found');
    }
    if (!reviewer.isAdmin && comment.authorId !== reviewer.id) {
      return errorResponse(c, 'forbidden');
    }
    await deleteTaskComment(c.env.DB, comment.id);
    emitLive(c, TASKS_CHANGED);
    return c.body(null, 204);
  })

  // Igual que en un documento: solo la raíz, y solo quien la escribió o un admin.
  .put('/tasks/:id/comments/:commentId/resolved', async (c) => {
    const reviewer = c.get('reviewer');
    const task = await findTask(c.env.DB, c.req.param('id'));
    const comment = await findTaskComment(c.env.DB, c.req.param('commentId'));
    if (!task || !canSeeTask(reviewer, task) || comment?.taskId !== task.id) {
      return errorResponse(c, 'not_found');
    }
    if (comment.parentId !== null) return errorResponse(c, 'invalid_request');
    if (comment.authorId !== reviewer.id && !reviewer.isAdmin) {
      return errorResponse(c, 'forbidden');
    }
    const body = await readJsonObject(c);
    if (typeof body?.resolved !== 'boolean') {
      return errorResponse(c, 'invalid_request');
    }
    await setCommentResolved(
      c.env.DB,
      'task',
      task.id,
      comment.id,
      body.resolved,
      reviewer.id,
      new Date().toISOString(),
    );
    emitLive(c, TASKS_CHANGED);
    return c.body(null, 204);
  })

  .delete('/tasks/:id', async (c) => {
    const reviewer = c.get('reviewer');
    const task = await findTask(c.env.DB, c.req.param('id'));
    if (!task) return errorResponse(c, 'not_found');
    if (!canDeleteTask(reviewer, task)) return errorResponse(c, 'forbidden');
    await deleteTask(c.env.DB, task, reviewer.id, new Date().toISOString());
    return c.body(null, 204);
  });
