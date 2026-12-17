import type {
  NotificationChange,
  NotificationTask,
  NotificationThread,
} from '@colaboradocs/review-core';

/** La página donde viven los comentarios de un documento o una presentación (`deck:<id>`). */
export function threadPath(documentId: string): string {
  return documentId.startsWith('deck:')
    ? `/p/${encodeURIComponent(documentId.slice('deck:'.length))}`
    : `/d/${encodeURIComponent(documentId)}`;
}

/** Un aviso ya listo para pintar, sea de lo que sea. */
export type Notice = {
  key: string;
  kind: string;
  title: string;
  authorId: string;
  authorName: string;
  authorAvatarAt: string | null;
  text: string;
  at: string;
  /** Cuántas cosas nuevas trae; 0, ya visto. */
  unread: number;
  /** Solo los hilos de comentarios se resuelven. */
  open: boolean;
  source:
    | { thread: NotificationThread }
    | { change: NotificationChange }
    | { task: NotificationTask };
};

export type NoticeView = 'unread' | 'open' | 'all';

const fromThread = (thread: NotificationThread): Notice => ({
  key: `thread:${thread.rootId}`,
  kind: thread.documentId.startsWith('deck:')
    ? 'Comentario en presentación'
    : 'Comentario en documento',
  title: thread.documentTitle,
  authorId: thread.lastAuthorId,
  authorName: thread.lastAuthor,
  authorAvatarAt: thread.lastAuthorAvatarAt,
  text: thread.lastText,
  at: thread.lastAt,
  unread: thread.unread,
  open: !thread.resolved,
  source: { thread },
});

const fromChange = (change: NotificationChange): Notice => ({
  key: `change:${change.documentId}`,
  kind: 'Cambios en documento',
  title: change.documentTitle,
  authorId: change.actorId,
  authorName: change.actorName,
  authorAvatarAt: change.actorAvatarAt,
  text: `Publicó la versión ${change.version}`,
  at: change.at,
  unread: change.unread ? 1 : 0,
  open: false,
  source: { change },
});

const fromTask = (notice: NotificationTask): Notice => ({
  key: `${notice.kind}:${notice.task.id}`,
  kind:
    notice.kind === 'comment' ? 'Comentario en tarea' : 'Asignación de tarea',
  title: notice.task.title,
  authorId: notice.actorId,
  authorName: notice.actorName,
  authorAvatarAt: notice.actorAvatarAt,
  text: notice.kind === 'comment' ? notice.text : 'Te asignó esta tarea',
  at: notice.at,
  unread: notice.unread,
  open: false,
  source: { task: notice },
});

/** Los avisos de una pestaña: primero lo nuevo y, dentro de cada grupo, lo más reciente. */
export function listNotices(
  threads: NotificationThread[],
  changes: NotificationChange[],
  tasks: NotificationTask[],
  view: NoticeView,
): Notice[] {
  return [
    ...threads.map(fromThread),
    ...changes.map(fromChange),
    ...tasks.map(fromTask),
  ]
    .filter((notice) => {
      if (view === 'unread') return notice.unread > 0;
      return view === 'all' || notice.open;
    })
    .sort(
      (a, b) =>
        Number(b.unread > 0) - Number(a.unread > 0) || b.at.localeCompare(a.at),
    );
}
