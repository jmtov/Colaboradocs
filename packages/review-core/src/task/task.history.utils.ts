import type { AuditChange } from '../review/audit.types';
import type { Task, TaskPatch } from './task.types';
import { statusOfPatch } from './task.utils';

/** Qué campo de una tarea cambió (o si se creó o se borró), para su historial. */
export type TaskChangeField =
  | 'created'
  | 'deleted'
  | 'title'
  | 'description'
  | 'dueDate'
  | 'assigneeId'
  | 'documentId'
  | 'blockId'
  | 'status'
  | 'blockedReason'
  | 'labelIds';

/** Un cambio: el valor de antes y el de después, como texto (las etiquetas, una lista JSON de ids); `null` si no había. */
export type TaskChange = AuditChange & { field: TaskChangeField };

function labelIdsText(ids: string[]): string | null {
  return ids.length === 0 ? null : JSON.stringify([...ids].sort());
}

/**
 * Lo que de verdad cambia un parche sobre una tarea, campo por campo. Lo que el parche repite
 * sin cambiarlo no cuenta, para que el historial no se llene de ruido.
 */
export function diffTask(task: Task, patch: TaskPatch): TaskChange[] {
  const changes: TaskChange[] = [];
  const push = (
    field: TaskChangeField,
    from: string | null,
    to: string | null,
  ) => {
    if (from !== to) changes.push({ field, from, to });
  };
  if (patch.title !== undefined) push('title', task.title, patch.title);
  if (patch.description !== undefined) {
    push(
      'description',
      task.description ? JSON.stringify(task.description) : null,
      patch.description ? JSON.stringify(patch.description) : null,
    );
  }
  if (patch.dueDate !== undefined) push('dueDate', task.dueDate, patch.dueDate);
  if (patch.blockedReason !== undefined) {
    push('blockedReason', task.blockedReason, patch.blockedReason);
  }
  if (patch.assigneeId !== undefined) {
    push('assigneeId', task.assigneeId, patch.assigneeId);
  }
  if (patch.documentId !== undefined) {
    push('documentId', task.documentId, patch.documentId);
  }
  // Cambiar de documento suelta el bloque (salvo que venga uno nuevo), igual que al guardar.
  if (patch.blockId !== undefined) {
    push('blockId', task.blockId, patch.blockId);
  } else if (
    patch.documentId !== undefined &&
    patch.documentId !== task.documentId
  ) {
    push('blockId', task.blockId, null);
  }
  const status = statusOfPatch(patch);
  if (status !== undefined) push('status', task.status, status);
  if (patch.labelIds !== undefined) {
    push(
      'labelIds',
      labelIdsText(task.labels.map((label) => label.id)),
      labelIdsText(patch.labelIds),
    );
  }
  return changes;
}
