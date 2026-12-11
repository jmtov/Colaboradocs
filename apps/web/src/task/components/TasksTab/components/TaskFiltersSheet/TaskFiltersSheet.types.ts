import type { CatalogLabel, TaskStatus } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { TaskGrouping, TaskLayout } from '../../TasksTab.types';

/** Lo que elige la hoja: los documentos, la etiqueta y el estado de los que mostrar tareas (vacío o `null`, todos), y cómo se agrupan. */
export type TaskFilters = {
  documentIds: string[];
  labelId: string | null;
  status: TaskStatus | null;
  grouping: TaskGrouping;
  layout: TaskLayout;
  /** El orden de los grupos al agrupar por estado. */
  statusOrder: TaskStatus[];
};

export type TaskFiltersSheetProps = SheetLayerProps<TaskFilters> & {
  /** Los filtros aplicados ahora. */
  current: TaskFilters;
  /** Los documentos que tienen tareas, con cuántas. */
  documents: { id: string; title: string; count: number }[];
  /** Las etiquetas que se pueden elegir; sin ninguna, no se muestra ese grupo. */
  labels: CatalogLabel[];
};
