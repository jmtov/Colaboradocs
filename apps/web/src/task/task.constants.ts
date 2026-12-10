import type { TaskStatus } from '@colaboradocs/review-core';

/** Cómo se llama cada estado de una tarea, en singular (una fila, un selector). */
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Por hacer',
  doing: 'En curso',
  done: 'Hecha',
};
