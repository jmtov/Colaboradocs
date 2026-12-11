import type { Reviewer } from '../review/review.types';
import type { Task, TaskPatch } from './task.types';
import { statusOfPatch } from './task.utils';

export type TaskViewer = Pick<Reviewer, 'id' | 'isAdmin' | 'isAgent'> & {
  /** Las etiquetas donde la persona tiene `label:tasks` (el servidor las lee de la base). Sin esto, ninguna. */
  managedLabelIds?: readonly string[];
};

/**
 * ¿Cuida la persona alguna de estas etiquetas, o sea, tiene `label:tasks` en ella? Quien cuida la etiqueta de
 * una tarea la gestiona como un admin: asignarla, reasignarla y editarla. Basta una etiqueta de las que lleva.
 * Un admin no pasa por aquí: lo puede todo.
 */
export function managesTaskLabels(
  viewer: TaskViewer,
  labelIds: readonly string[],
): boolean {
  const managed = viewer.managedLabelIds ?? [];
  return labelIds.some((id) => managed.includes(id));
}

/**
 * La única fuente de verdad de quién ve y quién cambia una tarea: las rutas, el manual y la
 * web la llaman, nadie lo decide a mano. Hoy todas las personas con PIN ven todas las tareas;
 * cuando una etiqueta pase a ser un ámbito, solo cambia esta función y de dónde salen sus datos.
 */
export function canSeeTask(_viewer: TaskViewer, _task: Task): boolean {
  return true;
}

/** Quién la tiene a su cargo: la persona asignada o, si no hay nadie, quien la creó. */
function holdsTask(viewer: TaskViewer, task: Task): boolean {
  return task.assigneeId === null
    ? task.createdById === viewer.id
    : task.assigneeId === viewer.id;
}

/**
 * Quién puede aplicar un cambio. Un admin, todos; quien cuida una etiqueta de la tarea (`managesTaskLabels`), también.
 * Asignársela a sí misma, cualquiera; pasarla a otra persona
 * o dejarla sin asignar, quien la tiene (sin asignado, quien la creó).
 * El estado (o `done`), solo quien la tiene asignada (sin asignado, quien la creó). Título, descripción, fecha, documento, bloque y etiqueta,
 * quien la creó. Quien no la ve, no la cambia.
 */
export function canManageTask(
  viewer: TaskViewer,
  task: Task,
  patch: TaskPatch,
): boolean {
  if (!canSeeTask(viewer, task)) return false;
  if (viewer.isAdmin) return true;
  if (
    managesTaskLabels(
      viewer,
      task.labels.map((label) => label.id),
    )
  ) {
    return true;
  }
  // Tomarla (asignársela a sí misma) vale para cualquier persona; pasarla a otra o dejarla sin
  // asignar, solo quien la tiene a su cargo (o un admin, arriba).
  if (
    patch.assigneeId !== undefined &&
    patch.assigneeId !== viewer.id &&
    !holdsTask(viewer, task)
  ) {
    return false;
  }
  // El estado y el bloqueo los cambia quien la tiene; sin nadie asignado, quien la creó (o un admin, arriba).
  if (
    (statusOfPatch(patch) !== undefined || patch.blockedReason !== undefined) &&
    !holdsTask(viewer, task)
  ) {
    return false;
  }
  const editsDetails =
    patch.title !== undefined ||
    patch.description !== undefined ||
    patch.dueDate !== undefined ||
    patch.documentId !== undefined ||
    patch.blockId !== undefined ||
    patch.labelIds !== undefined;
  return !editsDetails || task.createdById === viewer.id;
}

/** Quién puede borrar una tarea: quien la creó o un admin. */
export function canDeleteTask(viewer: TaskViewer, task: Task): boolean {
  return (
    canSeeTask(viewer, task) &&
    (viewer.isAdmin || task.createdById === viewer.id)
  );
}
