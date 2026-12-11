/** Largo máximo del nombre de una etiqueta. */
export const MAX_LABEL_LENGTH = 40;

/** Cuántas etiquetas puede llevar una tarea, un documento o una presentación. */
export const MAX_LABELS_PER_ITEM = 10;

/** Largo máximo del nombre de un grupo de etiquetas. */
export const MAX_LABEL_GROUP_LENGTH = 40;

/** Largo máximo de la descripción de una etiqueta. */
export const MAX_LABEL_DESCRIPTION_LENGTH = 500;

/** Largo máximo del nombre de un icono de etiqueta (un nombre del registro de iconos de las presentaciones). */
export const MAX_LABEL_ICON_LENGTH = 40;

/**
 * Los colores que puede llevar una etiqueta: los de las categorías de las presentaciones (los seis ejes de
 * Juntanza y los del Pacto), con su versión clara y oscura. Se guarda el `id`, no el valor: así se pueden atar
 * después a los de un tema. Nunca se usan como color de texto: solo de acento.
 */
export const LABEL_COLORS = [
  { id: 'blue', name: 'Azul', light: '#2a78d6', dark: '#3987e5' },
  { id: 'green', name: 'Verde', light: '#1baf7a', dark: '#199e70' },
  { id: 'purple', name: 'Morado', light: '#6250d6', dark: '#9085e9' },
  { id: 'amber', name: 'Ámbar', light: '#eda100', dark: '#c98500' },
  { id: 'pink', name: 'Rosa', light: '#e87ba4', dark: '#d55181' },
  { id: 'forest', name: 'Verde bosque', light: '#008300', dark: '#0ca30c' },
  { id: 'orange', name: 'Naranja', light: '#ff8a00', dark: '#ff8a00' },
  { id: 'red', name: 'Rojo', light: '#d9382f', dark: '#e5584f' },
  { id: 'teal', name: 'Turquesa', light: '#0e8f8f', dark: '#2bb3b3' },
  { id: 'gray', name: 'Gris', light: '#5c5a4d', dark: '#c9c5ab' },
] as const;

/** Largo máximo del nombre de un rol de etiqueta. */
export const MAX_LABEL_ROLE_LENGTH = 40;

/** Cuántas asignaciones (persona y rol) caben en una etiqueta. */
export const MAX_LABEL_ASSIGNMENTS = 30;

/**
 * Los permisos que puede llevar un rol de etiqueta, y que valen **solo dentro de esa etiqueta**. El catálogo
 * vive aquí, en el código: el admin elige cuáles lleva cada rol, no los inventa.
 * `label:edit` cambia la descripción; `label:assign` cambia quién tiene qué rol. Nombre, borrado, grupos y
 * roles siguen siendo de `labels:admin`.
 * `label:tasks` gestiona las tareas que llevan la etiqueta: crearlas sin asignar o para otra persona, asignarlas,
 * reasignarlas y editarlas, y ordenar su lista (ver `managesTaskLabels`). No borra tareas.
 * `label:content` crea documentos ya con la etiqueta (y, más adelante, gestiona los que la llevan).
 */
export const LABEL_PERMISSIONS = [
  'label:edit',
  'label:assign',
  'label:tasks',
  'label:content',
] as const;
