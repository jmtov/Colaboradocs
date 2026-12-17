import type {
  NotificationTask,
  Reviewer,
  ReviewerLabel,
} from '@colaboradocs/review-core';
import { canSeeTask, splitMentions } from '@colaboradocs/review-core';
import { listTasks } from '@/task/task.queries';

type Kind = NotificationTask['kind'];
type Person = ReviewerLabel & { id: string };

type EventRow = {
  seq: number;
  taskId: string;
  actorId: string;
  actorName: string;
  actorAvatarAt: string | null;
  at: string;
  text: string;
};

const ACTOR = `r.name AS actorName, av.updated_at AS actorAvatarAt`;
const ACTOR_JOIN = (column: string) => `
  JOIN reviewers r ON r.id = ${column}
  LEFT JOIN avatars av ON av.reviewer_id = r.id`;

const COMMENTS = `
  SELECT c.rowid AS seq, c.entity_id AS taskId, c.reviewer_id AS actorId, ${ACTOR},
         c.created_at AS at, c.text
  FROM comments c ${ACTOR_JOIN('c.reviewer_id')}
  WHERE c.entity_kind = 'task' AND c.text IS NOT NULL
  ORDER BY c.rowid`;

/**
 * Cuando otra persona le puso una tarea: al reasignarla, o al crearla ya a su nombre (la creación
 * no deja el responsable en el historial, así que vale si nunca se reasignó).
 */
const ASSIGNMENTS = `
  SELECT e.rowid AS seq, e.entity_id AS taskId, e.actor_id AS actorId, ${ACTOR}, e.at, '' AS text
  FROM audit_events e ${ACTOR_JOIN('e.actor_id')}
  WHERE e.entity_kind = 'task' AND e.actor_id != ?1
    AND ((e.field = 'assigneeId' AND e.to_value = ?1)
      OR (e.field = 'created' AND NOT EXISTS (
        SELECT 1 FROM audit_events m
        WHERE m.entity_kind = 'task' AND m.entity_id = e.entity_id AND m.field = 'assigneeId')))
  ORDER BY e.rowid`;

async function readMarks(db: D1Database, reviewerId: string) {
  const [baseline, reads] = await Promise.all([
    db
      .prepare('SELECT comment_seq, event_seq FROM task_read_baseline')
      .first<{ comment_seq: number; event_seq: number }>(),
    db
      .prepare('SELECT item, seq FROM task_reads WHERE reviewer_id = ?')
      .bind(reviewerId)
      .all<{ item: string; seq: number }>(),
  ]);
  const marks = new Map(reads.results.map((r) => [r.item, r.seq]));
  return (kind: Kind, taskId: string) =>
    Math.max(
      (kind === 'comment' ? baseline?.comment_seq : baseline?.event_seq) ?? 0,
      marks.get(`${kind}:*`) ?? 0,
      marks.get(`${kind}:${taskId}`) ?? 0,
    );
}

/**
 * Los avisos de tareas: lo último que otras personas comentaron en las suyas (la tiene, la creó,
 * comentó o la mencionan) y las que le asignaron y siguen a su nombre.
 */
export async function listTaskNotifications(
  db: D1Database,
  reviewer: Reviewer,
  people: Person[],
): Promise<NotificationTask[]> {
  const [tasks, comments, assignments, readUpTo] = await Promise.all([
    listTasks(db, {}),
    db.prepare(COMMENTS).all<EventRow>(),
    db.prepare(ASSIGNMENTS).bind(reviewer.id).all<EventRow>(),
    readMarks(db, reviewer.id),
  ]);
  const me = people.find((person) => person.id === reviewer.id);
  const byTask = Map.groupBy(comments.results, (row) => row.taskId);
  const assigned = new Map(assignments.results.map((r) => [r.taskId, r]));
  const notices: NotificationTask[] = [];
  for (const task of tasks) {
    if (!canSeeTask(reviewer, task)) continue;
    const add = (kind: Kind, row: EventRow, unread: number) => {
      const { taskId, ...event } = row;
      notices.push({ ...event, kind, task, unread });
    };

    const all = byTask.get(task.id) ?? [];
    const takesPart =
      task.assigneeId === reviewer.id ||
      task.createdById === reviewer.id ||
      all.some(
        (comment) =>
          comment.actorId === reviewer.id ||
          splitMentions(comment.text, people).some(
            (part) => part.kind === 'mention' && part.person === me,
          ),
      );
    const others = all.filter((comment) => comment.actorId !== reviewer.id);
    const last = others.at(-1);
    if (takesPart && last) {
      const mark = readUpTo('comment', task.id);
      add('comment', last, others.filter((c) => c.seq > mark).length);
    }

    const assignment = assigned.get(task.id);
    if (assignment && task.assigneeId === reviewer.id) {
      const unread = assignment.seq > readUpTo('assignment', task.id) ? 1 : 0;
      add('assignment', assignment, unread);
    }
  }
  return notices;
}

const UPSERT = `
  INSERT INTO task_reads (reviewer_id, item, seq) VALUES (?, ?, ?)
  ON CONFLICT (reviewer_id, item) DO UPDATE SET seq = MAX(seq, excluded.seq)`;

export async function markTaskRead(
  db: D1Database,
  reviewerId: string,
  taskId: string,
  kind: Kind,
  seq: number,
): Promise<void> {
  await db.prepare(UPSERT).bind(reviewerId, `${kind}:${taskId}`, seq).run();
}

export function markAllTasksStatements(
  db: D1Database,
  reviewerId: string,
): D1PreparedStatement[] {
  const all = (kind: Kind, table: 'comments' | 'audit_events') =>
    db
      .prepare(
        `INSERT INTO task_reads (reviewer_id, item, seq)
         SELECT ?, ?, COALESCE(MAX(rowid), 0) FROM ${table} WHERE true
         ON CONFLICT (reviewer_id, item) DO UPDATE SET seq = excluded.seq`,
      )
      .bind(reviewerId, `${kind}:*`);
  return [all('comment', 'comments'), all('assignment', 'audit_events')];
}
