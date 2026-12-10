/** Una etiqueta tal como la lleva un elemento: lista cerrada por instancia, la crean y renombran los admins, y sirve igual a tareas, documentos y presentaciones. */
export type Label = {
  id: string;
  name: string;
};

/** Una etiqueta del catálogo: además, el grupo al que pertenece (`null` si no tiene). */
export type CatalogLabel = Label & {
  groupId: string | null;
};

/** Un grupo de etiquetas: ordena el selector y los filtros, y permite filtrar por un grupo entero. */
export type LabelGroup = {
  id: string;
  name: string;
};

/** Lo que se puede etiquetar. */
export type LabelledKind = 'task' | 'document' | 'deck';
