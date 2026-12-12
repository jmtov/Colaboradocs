import type { Task, TaskPatch } from '@colaboradocs/review-core';
import type { SyncEntry } from '@colaboradocs/review-ui';
import { TASK_STATUS_LABELS } from '@/task/task.constants';

export type EntryDescription = {
  /** Qué se hizo («Marcar como hecha», «Comentario en la tarea»). */
  what: string;
  /** Sobre qué (el título de la tarea o del documento); vacío si no se supo. */
  subject: string | null;
  /** El texto que escribió la persona, para que no se pierda aunque se descarte. */
  text: string | null;
};

/** En palabras, lo que cambia un cambio de tarea; varios se unen con «·». */
export function describePatch(patch: TaskPatch): string {
  const parts: string[] = [];
  if (patch.status !== undefined) {
    parts.push(
      patch.status === 'done'
        ? 'Marcar como hecha'
        : `Pasar a «${TASK_STATUS_LABELS[patch.status]}»`,
    );
  } else if (patch.done !== undefined) {
    parts.push(patch.done ? 'Marcar como hecha' : 'Volver a abrir');
  }
  if (patch.title !== undefined) parts.push(`Título: «${patch.title}»`);
  if (patch.description !== undefined) {
    parts.push(
      patch.description === null
        ? 'Quitar la descripción'
        : 'Cambiar la descripción',
    );
  }
  if (patch.dueDate !== undefined) {
    parts.push(
      patch.dueDate === null ? 'Quitar la fecha' : `Fecha: ${patch.dueDate}`,
    );
  }
  if (patch.blockedReason !== undefined) {
    parts.push(
      patch.blockedReason === null
        ? 'Quitar el bloqueo'
        : `Bloqueada: «${patch.blockedReason}»`,
    );
  }
  return parts.join(' · ');
}

export function describeEntry(entry: SyncEntry): EntryDescription {
  const op = entry.payload;
  const subject = op.label ?? null;
  switch (op.kind) {
    case 'task.patch':
      return { what: describePatch(op.patch), subject, text: null };
    case 'task.comment':
      return { what: 'Comentario en la tarea', subject, text: op.text };
    case 'block.comment':
      return {
        what: 'Comentario en el documento',
        subject,
        text: op.comment.text,
      };
    case 'block.approval':
      return {
        what: op.approved ? 'OK en un bloque' : 'Quitar el OK de un bloque',
        subject,
        text: null,
      };
  }
}

/** Cómo está ahora lo que se quiso cambiar, cuando el servidor lo dijo (un conflicto de tarea); null si no. */
export function describeCurrent(detail: unknown): string | null {
  if (typeof detail !== 'object' || detail === null) return null;
  const task = detail as Partial<Task>;
  const parts: string[] = [];
  if (typeof task.title === 'string') parts.push(`«${task.title}»`);
  if (task.status) parts.push(TASK_STATUS_LABELS[task.status]);
  if (task.blockedReason) parts.push(`bloqueada: ${task.blockedReason}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** «1 cambio» / «3 cambios». */
export function countChanges(count: number): string {
  return count === 1 ? '1 cambio' : `${count} cambios`;
}
