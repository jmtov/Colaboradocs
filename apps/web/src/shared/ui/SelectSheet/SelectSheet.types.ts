import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { Component, JSX } from 'solid-js';

/** Un elemento de la lista. Cada caso adapta sus datos a esta forma (con una función pura). */
export type SelectItem = {
  id: string;
  title: string;
  /** Una línea chica bajo el título. */
  description?: string;
  /** Una etiqueta a la derecha (el municipio de una persona, cuántas tareas tiene un documento…). */
  tag?: string;
  /** Un ícono antes del título (un estado, un tipo). */
  icon?: Component<{ class?: string }>;
  /** El color del ícono; sin él, el del texto. */
  tone?: 'muted' | 'ok' | 'success';
  /** Lo que va al inicio de la fila, antes del título (la imagen de una persona…). Se llama al pintar la fila. */
  leading?: () => JSX.Element;
  /** El grupo al que pertenece (ver `SelectGroup`); sin él, va en «Otros». */
  groupId?: string;
};

export type SelectGroup = { id: string; title: string };

/** Cómo se elige: uno o varios. */
export type SelectSelection = 'single' | 'multiple';

/**
 * Cuándo vale la elección: `tap` al tocar (única: elige y cierra; múltiple: cada toque avisa por `onChange`,
 * sin pie) o `confirm` con un botón (se puede cambiar de idea hasta confirmar).
 */
export type SelectMode = 'tap' | 'confirm';

/** Resuelve con los ids elegidos (vacío si no hay ninguno), o sin resultado si se cierra sin elegir. */
export type SelectSheetProps = SheetLayerProps<string[]> & {
  kicker?: string;
  title: string;
  description?: string;
  items: SelectItem[];
  groups?: SelectGroup[];
  selection: SelectSelection;
  /** Por omisión, `tap` en única y `confirm` en múltiple. */
  mode?: SelectMode;
  /** Los ids elegidos ahora. */
  selected: string[];
  /** Solo en única: una primera opción («Nadie», «Todos») que deja la elección vacía. */
  noneLabel?: string;
  /** Solo en múltiple: cuántas se pueden elegir como máximo; al llegar, las demás se deshabilitan. */
  max?: number;
  /** El buscador aparece con más elementos que esto (por omisión 5). */
  searchAbove?: number;
  /** Lo que se lee en el buscador. */
  searchLabel?: string;
  /** Lo que se lee si no hay ningún elemento («Todavía no hay etiquetas.»); por omisión, «Nada coincide.». */
  emptyLabel?: string;
  /** El título de la sección de los elementos sin grupo (por omisión «Otros»). */
  ungroupedTitle?: string;
  /** Texto del botón de confirmar (por omisión «Aplicar»). */
  confirmLabel?: string;
  /** Solo en múltiple con `tap`: se llama con la lista completa en cada toque. */
  onChange?: (ids: string[]) => void;
  /**
   * «Agregar uno más»: el que usa la hoja abre la hoja de esa entidad (que puede abrir otras: es recursivo)
   * y devuelve el elemento creado, que queda en la lista y elegido; sin resultado, no pasa nada.
   */
  create?: { label: string; run: () => Promise<SelectItem | undefined> };
  /**
   * Editar o borrar un elemento desde la lista (cada fila lleva sus botones). `edit` abre la hoja de esa entidad y
   * devuelve el elemento ya cambiado (sin resultado, no pasa nada); `remove` pide confirmación y dice si se borró.
   */
  manage?: ManageItems;
};

export type ManageItems = {
  edit?: (id: string) => Promise<SelectItem | undefined>;
  remove?: (id: string) => Promise<boolean>;
};
