import type {
  NotificationChange,
  Notifications,
  NotificationTask,
  NotificationThread,
} from '@colaboradocs/review-core';

/** De dónde viene un aviso: lo que hace falta para abrirlo. */
export type NoticeSource =
  | { thread: NotificationThread }
  | { change: NotificationChange }
  | { task: NotificationTask };

/** Un aviso que acaba de llegar. */
export type FreshNotice = { message: string; source: NoticeSource };

type Notice = {
  signature: string;
  unread: boolean;
  message: string;
  source: NoticeSource;
};

/** Cada aviso con una firma que cambia cuando llega algo nuevo en él. */
function notices(data: Notifications): Map<string, Notice> {
  const map = new Map<string, Notice>();
  for (const t of data.threads) {
    map.set(`thread:${t.rootId}`, {
      signature: t.lastCommentId,
      unread: t.unread > 0,
      message: `${t.lastAuthor} comentó en «${t.documentTitle}»`,
      source: { thread: t },
    });
  }
  for (const c of data.changes) {
    map.set(`change:${c.documentId}`, {
      signature: String(c.seq),
      unread: c.unread,
      message: `${c.actorName} publicó la versión ${c.version} de «${c.documentTitle}»`,
      source: { change: c },
    });
  }
  for (const n of data.tasks) {
    map.set(`${n.kind}:${n.task.id}`, {
      signature: String(n.seq),
      unread: n.unread > 0,
      message:
        n.kind === 'assignment'
          ? `${n.actorName} te asignó «${n.task.title}»`
          : `${n.actorName} comentó en «${n.task.title}»`,
      source: { task: n },
    });
  }
  return map;
}

/** Los avisos sin leer que no estaban (o cambiaron) entre una carga y la siguiente. */
export function freshNotices(
  previous: Notifications,
  next: Notifications,
): FreshNotice[] {
  const before = notices(previous);
  return [...notices(next)]
    .filter(
      ([key, notice]) =>
        notice.unread && before.get(key)?.signature !== notice.signature,
    )
    .map(([, { message, source }]) => ({ message, source }));
}
