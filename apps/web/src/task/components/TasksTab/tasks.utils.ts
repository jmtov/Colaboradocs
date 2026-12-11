import type { TaskGroupKey, TaskStatus } from '@colaboradocs/review-core';

/** Título de cada grupo de la lista, cuando se agrupa por fecha. */
export const GROUP_TITLES: Record<TaskGroupKey, string> = {
  overdue: 'Vencidas',
  week: 'Esta semana',
  later: 'Más adelante',
  undated: 'Sin fecha',
  done: 'Hechas',
};

/** Título del grupo de las tareas sin etiqueta, cuando se agrupa por etiqueta. */
export const NO_LABEL_TITLE = 'Sin etiqueta';

/** Título de cada grupo de la lista, cuando se agrupa por estado. */
export const STATUS_GROUP_TITLES: Record<TaskStatus, string> = {
  doing: 'En curso',
  todo: 'Por hacer',
  done: 'Hechas',
};

/** El orden por defecto de los grupos por estado (y de las columnas): de lo que falta a lo hecho. */
export const DEFAULT_STATUS_ORDER: TaskStatus[] = ['todo', 'doing', 'done'];
