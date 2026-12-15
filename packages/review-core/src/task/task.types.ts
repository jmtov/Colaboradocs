import type { Label } from '../review/label.types';
import type { RichDoc } from './description.types';

/** En qué va una tarea: por hacer, en curso o hecha. */
export type TaskStatus = 'todo' | 'doing' | 'done';

/** Una tarea asignada a una persona, con fecha límite; puede colgar de un documento y de un bloque. */
export type Task = {
  id: string;
  title: string;
  documentId: string | null;
  /** El título del documento, para mostrarlo sin pedirlo aparte; null si no cuelga de uno. */
  documentTitle: string | null;
  blockId: string | null;
  /** Quién la tiene; null si no tiene a nadie (una tarea sin asignar: pendiente de que alguien la tome). */
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeMunicipality: string | null;
  /** Cuándo cambió la imagen de perfil de quien la tiene (sirve de versión para la caché); null si no tiene imagen o no hay asignado. */
  assigneeAvatarAt: string | null;
  /** AAAA-MM-DD: un día, sin hora ni zona; null si no tiene fecha (una tarea de backlog, por planear). */
  dueDate: string | null;
  /** Cuándo se marcó hecha; null mientras no lo está. Va con `status`: `done` ⇔ hay fecha. */
  doneAt: string | null;
  status: TaskStatus;
  /** La descripción (JSON de TipTap básico); null si no tiene. */
  description: RichDoc | null;
  /** La descripción en texto plano, derivada: para buscar, para la fila y para el agente. Vacío si no tiene. */
  descriptionText: string;
  /** Sus etiquetas, por nombre; vacío si no tiene. */
  labels: Label[];
  /** Por qué está bloqueada (lo que la frena); null si no lo está. */
  blockedReason: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  /** Sube en cada cambio. Un cliente que trabajó sin red la manda de vuelta (`expectedVersion`) para que el servidor detecte si otra persona la tocó. */
  version: number;
};

export type NewTask = {
  title: string;
  /** Sin esto o `null`, la tarea no tiene fecha. */
  dueDate?: string | null;
  /** A quién se asigna; sin esto, a quien la crea; `null`, a nadie. Asignar a otra persona, o a nadie, es de admins. */
  assigneeId?: string | null;
  documentId?: string | null;
  /** Solo con `documentId`. */
  blockId?: string | null;
  /** Etiquetas de la lista; sin esto, la tarea no lleva. */
  labelIds?: string[];
  /** Ya validada (ver `parseDescription`); sin esto o `null`, sin descripción. */
  description?: RichDoc | null;
  /** Sin esto, `todo`. */
  status?: TaskStatus;
};

/** Cambios sobre una tarea; lo que no viene no se toca. */
export type TaskPatch = {
  /** Atajo de `status`: `true` es `done` y `false` es `todo`. Con `status` tienen que coincidir. */
  done?: boolean;
  status?: TaskStatus;
  /** Las etiquetas que queda llevando (la lista completa; vacía las quita todas). */
  labelIds?: string[];
  title?: string;
  /** La descripción nueva, o `null` para quitarla. */
  description?: RichDoc | null;
  /** La fecha nueva, o `null` para quitarla. */
  dueDate?: string | null;
  /** Marcarla bloqueada con el motivo, o `null` para quitar el bloqueo. Lo hace quien puede cambiar su estado. */
  blockedReason?: string | null;
  /** Pasarla a otra persona, o `null` para dejarla sin asignar. Solo admins. */
  assigneeId?: string | null;
  /** Asociarla a un documento, o `null` para soltarla. Al cambiar de documento se suelta el bloque. */
  documentId?: string | null;
  /** Colgarla de un bloque del documento (el de la tarea o el que viene en el mismo cambio), o `null`. */
  blockId?: string | null;
};

/** Un comentario en una tarea. */
export type TaskComment = {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  authorMunicipality: string | null;
  /** Versión de la imagen de perfil de quien comentó (para pedirla); null si no tiene. */
  authorAvatarAt: string | null;
  text: string;
  createdAt: string;
  /** Cuándo se editó el texto; null si nunca. */
  editedAt: string | null;
};

/** Una persona a quien se puede asignar una tarea. */
export type TaskPerson = {
  id: string;
  name: string;
  municipality: string | null;
  /** Versión de su imagen de perfil (para pedirla); sin ella, no tiene. */
  avatarAt?: string | null;
};

/** Cómo se agrupan las tareas en pantalla. */
export type TaskGroupKey = 'overdue' | 'week' | 'later' | 'undated' | 'done';

export type TaskGroup = { key: TaskGroupKey; tasks: Task[] };

/** Las tareas de un estado, para la vista «por estado». */
export type TaskStatusGroup = { status: TaskStatus; tasks: Task[] };

/** Las tareas de una etiqueta (o, con `label: null`, las que no tienen), para agrupar por etiqueta. */
export type TaskLabelGroup = { label: Label | null; tasks: Task[] };

/** Qué tan cerca está una tarea de su fecha, para ordenarla y colorearla. */
export type DueState =
  | 'done'
  | 'overdue'
  | 'today'
  | 'soon'
  | 'later'
  | 'undated';
