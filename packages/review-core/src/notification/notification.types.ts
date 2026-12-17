import type { Task } from '../task/task.types';

/** Un hilo que le toca a quien pregunta y pide atención: tiene algo sin leer o sigue sin resolver. */
export type NotificationThread = {
  documentId: string;
  documentTitle: string;
  rootId: string;
  blockId: string;
  blockExcerpt: string;
  /** El último comentario del hilo. */
  lastCommentId: string;
  lastAuthor: string;
  lastAuthorId: string;
  /** Cuándo subió su foto; null sin foto. */
  lastAuthorAvatarAt: string | null;
  lastText: string;
  lastAt: string;
  /** Comentarios de otras personas que quien pregunta no ha visto. */
  unread: number;
  resolved: boolean;
};

/** La última publicación de un documento que le toca a quien pregunta, hecha por otra persona. */
export type NotificationChange = {
  documentId: string;
  documentTitle: string;
  version: string;
  actorId: string;
  actorName: string;
  actorAvatarAt: string | null;
  at: string;
  /** Hasta dónde marcar como visto. */
  seq: number;
  unread: boolean;
};

/** Un aviso de una tarea: el último comentario ajeno, o que se la asignaron. */
export type NotificationTask = {
  kind: 'comment' | 'assignment';
  task: Task;
  actorId: string;
  actorName: string;
  actorAvatarAt: string | null;
  /** El comentario; vacío en una asignación. */
  text: string;
  at: string;
  /** Hasta dónde marcar como visto. */
  seq: number;
  /** Cuántas cosas nuevas; 0, ya visto. */
  unread: number;
};

export type Notifications = {
  tasks: NotificationTask[];
  /** Comentarios sin leer más documentos con cambios sin ver. */
  unread: number;
  changes: NotificationChange[];
  /** Primero lo sin leer; dentro de cada grupo, lo más reciente. */
  threads: NotificationThread[];
};
