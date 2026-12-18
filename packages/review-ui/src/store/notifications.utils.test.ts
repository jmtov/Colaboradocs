import type {
  NotificationChange,
  Notifications,
  NotificationTask,
  NotificationThread,
} from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import { freshNotices } from './notifications.utils';

const thread = (
  over: Partial<NotificationThread> = {},
): NotificationThread => ({
  documentId: 'd',
  documentTitle: 'Plan',
  rootId: 'h1',
  blockId: 'b1',
  blockExcerpt: 'Un párrafo',
  lastCommentId: 'c1',
  lastAuthor: 'Ana',
  lastAuthorId: 'r1',
  lastAuthorAvatarAt: null,
  lastText: 'hola',
  lastAt: '2026-12-01T10:00:00.000Z',
  unread: 1,
  resolved: false,
  ...over,
});

const change = (
  over: Partial<NotificationChange> = {},
): NotificationChange => ({
  documentId: 'd',
  documentTitle: 'Plan',
  version: '2',
  actorId: 'r1',
  actorName: 'Ana',
  actorAvatarAt: null,
  at: '2026-12-01T10:00:00.000Z',
  seq: 5,
  unread: true,
  ...over,
});

const task = (over: Partial<NotificationTask> = {}): NotificationTask => ({
  kind: 'assignment',
  task: {
    id: 't1',
    title: 'Imprimir',
    labels: [],
    status: 'todo',
    description: null,
    dueDate: null,
    assigneeId: 'r2',
    assigneeName: 'Luis',
    // Solo cuentan el id y el título: el resto de la tarea no se usa aquí.
  } as unknown as NotificationTask['task'],
  actorId: 'r1',
  actorName: 'Ana',
  actorAvatarAt: null,
  text: '',
  at: '2026-12-01T10:00:00.000Z',
  seq: 9,
  unread: 1,
  ...over,
});

const data = (over: Partial<Notifications> = {}): Notifications => ({
  unread: 0,
  threads: [],
  changes: [],
  tasks: [],
  ...over,
});

describe('freshNotices', () => {
  it('avisa de un hilo con comentario nuevo sin leer', () => {
    const before = data({ threads: [thread()] });
    const after = data({
      threads: [thread({ lastCommentId: 'c2', lastAuthor: 'Luis' })],
    });
    const [only, ...rest] = freshNotices(before, after);
    expect(rest).toEqual([]);
    expect(only?.message).toBe('Luis comentó en «Plan»');
    expect(only?.source).toEqual({
      thread: thread({ lastCommentId: 'c2', lastAuthor: 'Luis' }),
    });
  });

  it('avisa de un hilo que no existía', () => {
    const fresh = freshNotices(
      data(),
      data({ threads: [thread({ rootId: 'h2' })] }),
    );
    expect(fresh.map((notice) => notice.message)).toEqual([
      'Ana comentó en «Plan»',
    ]);
  });

  it('avisa de una versión nueva y de una tarea asignada o comentada', () => {
    const before = data();
    const after = data({
      changes: [change()],
      tasks: [
        task(),
        task({
          kind: 'comment',
          task: { ...task().task, id: 't2', title: 'Pegar carteles' },
        }),
      ],
    });
    expect(freshNotices(before, after).map((notice) => notice.message)).toEqual(
      [
        'Ana publicó la versión 2 de «Plan»',
        'Ana te asignó «Imprimir»',
        'Ana comentó en «Pegar carteles»',
      ],
    );
  });

  it('no avisa de lo que no cambió', () => {
    const same = data({
      threads: [thread()],
      changes: [change()],
      tasks: [task()],
    });
    expect(freshNotices(same, structuredClone(same))).toEqual([]);
  });

  it('no avisa de lo que ya está leído, aunque sea nuevo o haya cambiado', () => {
    const before = data({ threads: [thread()], changes: [change()] });
    const after = data({
      threads: [
        thread({ lastCommentId: 'c2', unread: 0 }),
        thread({ rootId: 'h2', unread: 0 }),
      ],
      changes: [change({ seq: 6, unread: false })],
      tasks: [task({ unread: 0 })],
    });
    expect(freshNotices(before, after)).toEqual([]);
  });

  it('un aviso que desaparece no genera nada', () => {
    expect(freshNotices(data({ threads: [thread()] }), data())).toEqual([]);
  });
});
