import type { Task, TaskPatch } from '@colaboradocs/review-core';
import type { SyncEntry } from '@colaboradocs/review-ui';
import { TASK_STATUS_LABELS } from '@/task/task.constants';

export type EntryDescription = {
  /** De qué se trata («Tarea», «Comentario en una tarea»). */
  kind: string;
  /** Sobre qué (el título de la tarea o del documento); vacío si no se supo. */
  subject: string | null;
  /** Lo que cambia la persona, línea por línea (cambios de tarea). */
  lines: string[];
  /** El texto que escribió la persona, para que no se pierda aunque se descarte. */
  text: string | null;
};

/** En palabras, lo que cambia un cambio de tarea, una línea por cambio. */
export function describePatchLines(patch: TaskPatch): string[] {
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
  return parts;
}

/** Lo mismo en una sola línea; varios se unen con «·». */
export function describePatch(patch: TaskPatch): string {
  return describePatchLines(patch).join(' · ');
}

export function describeEntry(entry: SyncEntry): EntryDescription {
  const op = entry.payload;
  const subject = op.label ?? null;
  switch (op.kind) {
    case 'task.patch':
      return {
        kind: 'Tarea',
        subject,
        lines: describePatchLines(op.patch),
        text: null,
      };
    case 'task.comment':
      return {
        kind: 'Comentario en una tarea',
        subject,
        lines: [],
        text: op.text,
      };
    case 'block.comment':
      return {
        kind: 'Comentario en un párrafo',
        subject,
        lines: [],
        text: op.comment.text,
      };
    case 'block.approval':
      return {
        kind: 'OK en un bloque',
        subject,
        lines: [op.approved ? 'Dar el OK' : 'Quitar el OK'],
        text: null,
      };
  }
}

/** Lo que el servidor dijo de la tarea en un conflicto: cómo está ahora y quién la tocó por última vez. */
export type ServerTask = {
  title: string | null;
  lines: string[];
  by: string | null;
  at: string | null;
};

export function describeServerTask(detail: unknown): ServerTask | null {
  if (typeof detail !== 'object' || detail === null) return null;
  const task = detail as Partial<Task> & {
    lastChange?: { by?: string | null; at?: string } | null;
  };
  const title = typeof task.title === 'string' ? task.title : null;
  const lines: string[] = [];
  if (title) lines.push(`Título: «${title}»`);
  if (task.status) lines.push(`Estado: ${TASK_STATUS_LABELS[task.status]}`);
  if (task.blockedReason) lines.push(`Bloqueada: «${task.blockedReason}»`);
  if (lines.length === 0) return null;
  return {
    title,
    lines,
    by: task.lastChange?.by ?? null,
    at: task.lastChange?.at ?? null,
  };
}

/** «1 cambio» / «3 cambios». */
export function countChanges(count: number): string {
  return count === 1 ? '1 cambio' : `${count} cambios`;
}
