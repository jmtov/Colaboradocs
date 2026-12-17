import { MAX_COMMENT_LENGTH } from '../review/review.constants';
import type { TaskStatus } from './task.types';

/** Largo máximo del título de una tarea. */
export const MAX_TASK_TITLE_LENGTH = 200;

/** Cuántas tareas caben en un solo lote (`POST /api/tasks/batch`). */
export const MAX_TASK_BATCH = 50;

/** Los estados de una tarea, en el orden en que avanza. */
export const TASK_STATUSES: readonly TaskStatus[] = ['todo', 'doing', 'done'];

/** Cuánto texto cabe en la descripción de una tarea (suma de todo su texto). */
export const MAX_DESCRIPTION_CHARS = 5000;

/** Cuántos nodos (párrafos, listas, textos…) caben en la descripción: tope para que nadie guarde un árbol enorme. */
export const MAX_DESCRIPTION_NODES = 500;

/** Cuántas listas pueden anidarse una dentro de otra. */
export const MAX_DESCRIPTION_LIST_DEPTH = 3;

/** Largo máximo de la dirección de un enlace. */
export const MAX_DESCRIPTION_LINK_LENGTH = 2000;

/** Los niveles de encabezado que admite una descripción. */
export const DESCRIPTION_HEADING_LEVELS = [3, 4] as const;

/** Cuántas tareas caben en una orden de reordenar la lista de una etiqueta. */
export const MAX_TASK_ORDER = 500;

/** Largo máximo del motivo por el que una tarea está bloqueada. */
export const MAX_BLOCKED_REASON_LENGTH = 200;

/** Largo máximo de un comentario de tarea. */
export const MAX_TASK_COMMENT_LENGTH = MAX_COMMENT_LENGTH;
