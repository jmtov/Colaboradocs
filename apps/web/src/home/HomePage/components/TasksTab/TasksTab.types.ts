/** De quién son las tareas que se ven: las mías o las de todo el equipo (solo lectura). */
export type TaskScope = 'mine' | 'team';

/** Cómo se reparten las tareas: por fecha (vencidas, esta semana…), por estado o por etiqueta. */
export type TaskGrouping = 'date' | 'status' | 'label';

/** Cómo se dibujan los grupos: uno bajo otro (lista) o uno al lado del otro (columnas). */
export type TaskLayout = 'list' | 'columns';
