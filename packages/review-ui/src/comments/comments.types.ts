import type { ReviewerLabel, ThreadComment } from '@colaboradocs/review-core';

/**
 * De dónde salen los comentarios y qué se puede hacer con ellos: lo dan la hoja de un documento y
 * el detalle de una tarea, y la lista se comporta igual en los dos. Las acciones devuelven true si
 * se guardó.
 */
export type CommentSource = {
  me: () => { id: string; isAdmin?: boolean } | undefined;
  /** A quiénes se puede mencionar. */
  people: () => ReviewerLabel[];
  avatarAt: (comment: ThreadComment) => string | null;
  /** Escrito sin conexión y todavía en la cola: el servidor aún no lo conoce. */
  isPending: (commentId: string) => boolean;
  add: (text: string) => Promise<boolean>;
  reply: (root: ThreadComment, text: string) => Promise<boolean>;
  edit: (commentId: string, text: string) => Promise<boolean>;
  remove: (commentId: string) => unknown;
  setResolved: (commentId: string, resolved: boolean) => unknown;
  maxLength?: number;
};
