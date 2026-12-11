/** Largo máximo del nombre de una etiqueta. */
export const MAX_LABEL_LENGTH = 40;

/** Cuántas etiquetas puede llevar una tarea, un documento o una presentación. */
export const MAX_LABELS_PER_ITEM = 10;

/** Largo máximo del nombre de un grupo de etiquetas. */
export const MAX_LABEL_GROUP_LENGTH = 40;

/** Largo máximo de la descripción de una etiqueta. */
export const MAX_LABEL_DESCRIPTION_LENGTH = 500;

/** Largo máximo del nombre de un rol de etiqueta. */
export const MAX_LABEL_ROLE_LENGTH = 40;

/** Cuántas asignaciones (persona y rol) caben en una etiqueta. */
export const MAX_LABEL_ASSIGNMENTS = 30;

/**
 * Los permisos que puede llevar un rol de etiqueta, y que valen **solo dentro de esa etiqueta**. El catálogo
 * vive aquí, en el código: el admin elige cuáles lleva cada rol, no los inventa.
 * `label:edit` cambia la descripción; `label:assign` cambia quién tiene qué rol. Nombre, borrado, grupos y
 * roles siguen siendo de `labels:admin`.
 */
export const LABEL_PERMISSIONS = ['label:edit', 'label:assign'] as const;
