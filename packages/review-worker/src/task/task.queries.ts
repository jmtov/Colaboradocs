import {
  descriptionToText,
  diffTask,
  type Label,
  type NewTask,
  parseDescription,
  type RichDoc,
  statusOfPatch,
  type Task,
  type TaskChange,
  type TaskComment,
  type TaskPatch,
  type TaskPerson,
  type TaskStatus,
} from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';
import { labelsByItem, setItemLabelsStatements } from '@/shared/label.queries';

type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  document_id: string | null;
  document_title: string | null;
  block_id: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  assignee_municipality: string | null;
  assignee_avatar_at: string | null;
  due_date: string | null;
  done_at: string | null;
  status: TaskStatus;
  blocked_reason: string | null;
  created_by: string;
  creator_name: string;
  created_at: string;
  version: number;
};

const TASK_SELECT = `
  SELECT t.id, t.title, t.description, t.document_id, d.title AS document_title, t.block_id,
         t.assignee_id, a.name AS assignee_name, a.municipality AS assignee_municipality,
         av.updated_at AS assignee_avatar_at,
         t.due_date, t.done_at, t.status, t.blocked_reason,
         t.created_by, c.name AS creator_name, t.created_at, t.version
  FROM tasks t
  LEFT JOIN reviewers a ON a.id = t.assignee_id
  LEFT JOIN avatars av ON av.reviewer_id = t.assignee_id
  JOIN reviewers c ON c.id = t.created_by
  LEFT JOIN documents d ON d.id = t.document_id AND d.archived_at IS NULL`;

/** La descripción guardada; si por lo que fuera no valida (a mano en la base), la tarea sale sin ella. */
function readDescription(raw: string | null): RichDoc | null {
  if (raw === null) return null;
  try {
    const parsed = parseDescription(JSON.parse(raw));
    return parsed.ok ? parsed.value : null;
  } catch {
    return null;
  }
}

function toTask(row: TaskRow, labels: Label[]): Task {
  const description = readDescription(row.description);
  return {
    id: row.id,
    title: row.title,
    description,
    descriptionText: descriptionToText(description),
    documentId: row.document_id,
    documentTitle: row.document_title,
    blockId: row.block_id,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name,
    assigneeMunicipality: row.assignee_municipality,
    assigneeAvatarAt: row.assignee_avatar_at,
    dueDate: row.due_date,
    doneAt: row.done_at,
    status: row.status,
    blockedReason: row.blocked_reason,
    labels,
    createdById: row.created_by,
    createdByName: row.creator_name,
    createdAt: row.created_at,
    version: row.version,
  };
}

/** Las tareas de las filas, cada una con sus etiquetas (una consulta para todas). */
async function toTasks(db: D1Database, rows: TaskRow[]): Promise<Task[]> {
  if (rows.length === 0) return [];
  const labels = await labelsByItem(
    db,
    'task',
    rows.map((row) => row.id),
  );
  return rows.map((row) => toTask(row, labels.get(row.id) ?? []));
}

export type TaskFilter = {
  assigneeId?: string;
  documentId?: string;
  labelId?: string;
  /** Los estados que se piden (cualquiera de ellos); vacío o sin esto, todos. */
  statuses?: TaskStatus[];
};

/** Las tareas que cumplen el filtro (sin filtro, todas), pendientes primero y por fecha. */
export async function listTasks(
  db: D1Database,
  filter: TaskFilter,
): Promise<Task[]> {
  const where: string[] = [];
  const values: string[] = [];
  if (filter.labelId) {
    where.push(
      "EXISTS (SELECT 1 FROM item_labels il WHERE il.kind = 'task' AND il.item_id = t.id AND il.label_id = ?)",
    );
    values.push(filter.labelId);
  }
  if (filter.statuses && filter.statuses.length > 0) {
    where.push(`t.status IN (${filter.statuses.map(() => '?').join(',')})`);
    values.push(...filter.statuses);
  }
  if (filter.assigneeId) {
    where.push('t.assignee_id = ?');
    values.push(filter.assigneeId);
  }
  if (filter.documentId) {
    where.push('t.document_id = ?');
    values.push(filter.documentId);
  }
  // Con una etiqueta, el orden que se le dio a su lista (sin lugar, al final); las hechas siempre al fondo.
  const byPosition = filter.labelId
    ? `, COALESCE((SELECT il.position FROM item_labels il WHERE il.kind = 'task' AND il.item_id = t.id AND il.label_id = ?), ${NO_POSITION})`
    : '';
  if (filter.labelId) values.push(filter.labelId);
  const { results } = await db
    .prepare(
      `${TASK_SELECT} ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY (t.done_at IS NOT NULL)${byPosition}, (t.due_date IS NULL), t.due_date, t.created_at`,
    )
    .bind(...values)
    .all<TaskRow>();
  return toTasks(db, results);
}

/** Lo que vale «sin lugar» al ordenar: después de cualquier posición real. */
const NO_POSITION = 1_000_000_000;

/** Los ids de las tareas que llevan la etiqueta. */
export async function taskIdsWithLabel(
  db: D1Database,
  labelId: string,
): Promise<Set<string>> {
  const { results } = await db
    .prepare(
      "SELECT item_id FROM item_labels WHERE kind = 'task' AND label_id = ?",
    )
    .bind(labelId)
    .all<{ item_id: string }>();
  return new Set(results.map((row) => row.item_id));
}

/** Pone el lugar de cada tarea en la lista de la etiqueta: la primera, 0; la siguiente, 1… Las que no vienen no se tocan. */
export async function setTaskOrder(
  db: D1Database,
  labelId: string,
  taskIds: string[],
): Promise<void> {
  await db.batch(
    taskIds.map((taskId, index) =>
      db
        .prepare(
          "UPDATE item_labels SET position = ? WHERE kind = 'task' AND item_id = ? AND label_id = ?",
        )
        .bind(index, taskId, labelId),
    ),
  );
}

export async function findTask(
  db: D1Database,
  id: string,
): Promise<Task | null> {
  const row = await db
    .prepare(`${TASK_SELECT} WHERE t.id = ?`)
    .bind(id)
    .first<TaskRow>();
  if (!row) return null;
  const [task] = await toTasks(db, [row]);
  return task ?? null;
}

/** Las tareas con esos ids, en el mismo orden. */
export async function findTasks(
  db: D1Database,
  ids: string[],
): Promise<Task[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(`${TASK_SELECT} WHERE t.id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<TaskRow>();
  const byId = new Map(
    (await toTasks(db, results)).map((task) => [task.id, task]),
  );
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** ¿Existe esa persona y sigue con acceso? Solo a ellas se les asignan tareas. */
export async function isActiveReviewer(
  db: D1Database,
  id: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT 1 AS found FROM reviewers WHERE id = ? AND revoked_at IS NULL',
    )
    .bind(id)
    .first();
  return row !== null;
}

export async function documentExists(
  db: D1Database,
  id: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT 1 AS found FROM documents WHERE id = ? AND archived_at IS NULL',
    )
    .bind(id)
    .first();
  return row !== null;
}

/** Quién tocó la tarea por última vez y cuándo (del historial); null si no hay registro o esa persona ya no existe. */
export async function findLastTaskChange(
  db: D1Database,
  taskId: string,
): Promise<{ by: string | null; at: string } | null> {
  const row = await db
    .prepare(
      `SELECT a.at, r.name
       FROM audit_events a LEFT JOIN reviewers r ON r.id = a.actor_id
       WHERE a.entity_kind = 'task' AND a.entity_id = ?
       ORDER BY a.at DESC, a.rowid DESC LIMIT 1`,
    )
    .bind(taskId)
    .first<{ at: string; name: string | null }>();
  return row ? { by: row.name, at: row.at } : null;
}

/** El historial de una tarea, en el mismo lote que el cambio. */
function eventStatements(
  db: D1Database,
  taskId: string,
  actorId: string,
  nowIso: string,
  changes: TaskChange[],
): D1PreparedStatement[] {
  return auditStatements(db, 'task', taskId, actorId, nowIso, changes);
}

/** Insertar la tarea y, en el mismo lote, sus etiquetas y su primera entrada del historial. */
function insertStatements(
  db: D1Database,
  task: NewTask & { assigneeId: string | null },
  createdBy: string,
  id: string,
  nowIso: string,
): D1PreparedStatement[] {
  const status = task.status ?? 'todo';
  return [
    db
      .prepare(
        `INSERT INTO tasks (id, title, description, document_id, block_id, assignee_id, due_date, status, done_at, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        task.title,
        task.description ? JSON.stringify(task.description) : null,
        task.documentId ?? null,
        task.blockId ?? null,
        task.assigneeId,
        task.dueDate ?? null,
        status,
        status === 'done' ? nowIso : null,
        createdBy,
        nowIso,
      ),
    ...(task.labelIds && task.labelIds.length > 0
      ? setItemLabelsStatements(db, 'task', id, task.labelIds)
      : []),
    ...eventStatements(db, id, createdBy, nowIso, [
      { field: 'created', from: null, to: task.title },
    ]),
  ];
}

export async function insertTask(
  db: D1Database,
  task: NewTask & { assigneeId: string | null },
  createdBy: string,
  id: string,
  nowIso: string,
): Promise<void> {
  await db.batch(insertStatements(db, task, createdBy, id, nowIso));
}

/** Inserta todas las tareas en una sola transacción: o entran todas o ninguna. Devuelve sus ids, en orden. */
export async function insertTasks(
  db: D1Database,
  tasks: (NewTask & { assigneeId: string | null })[],
  createdBy: string,
  nowIso: string,
): Promise<string[]> {
  const ids = tasks.map(() => crypto.randomUUID());
  await db.batch(
    tasks.flatMap((task, index) =>
      insertStatements(db, task, createdBy, ids[index] as string, nowIso),
    ),
  );
  return ids;
}

/** Aplica los cambios que vienen; el estado (o `done`) mantiene la fecha de cierre: `done` ⇔ hay fecha. */
export async function updateTask(
  db: D1Database,
  id: string,
  patch: TaskPatch,
  nowIso: string,
  /** Quién lo cambia y cómo estaba la tarea antes: de ahí sale el historial. */
  actorId: string,
  before: Task,
  /** La versión que vio quien cambia: si ya no es esa, no se aplica nada y devuelve `false`. Sin esto, el último gana. */
  expectedVersion?: number,
): Promise<boolean> {
  const sets: string[] = [];
  const values: (string | null)[] = [];
  if (patch.title !== undefined) {
    sets.push('title = ?');
    values.push(patch.title);
  }
  if (patch.description !== undefined) {
    sets.push('description = ?');
    values.push(patch.description ? JSON.stringify(patch.description) : null);
  }
  if (patch.dueDate !== undefined) {
    sets.push('due_date = ?');
    values.push(patch.dueDate);
  }
  if (patch.assigneeId !== undefined) {
    sets.push('assignee_id = ?');
    values.push(patch.assigneeId);
  }
  if (patch.documentId !== undefined) {
    // Cambiar de documento suelta el bloque, que era del anterior, salvo que venga uno nuevo.
    sets.push('document_id = ?', 'block_id = ?');
    values.push(
      patch.documentId,
      patch.documentId ? (patch.blockId ?? null) : null,
    );
  } else if (patch.blockId !== undefined) {
    sets.push('block_id = ?');
    values.push(patch.blockId);
  }
  if (patch.blockedReason !== undefined) {
    sets.push('blocked_reason = ?');
    values.push(patch.blockedReason);
  }
  const status = statusOfPatch(patch);
  if (status !== undefined) {
    // Una tarea que ya estaba hecha conserva su fecha de cierre al volver a marcarse hecha.
    sets.push('status = ?');
    values.push(status);
    if (status === 'done') {
      sets.push('done_at = COALESCE(done_at, ?)');
      values.push(nowIso);
    } else {
      sets.push('done_at = NULL');
    }
  }
  const changes = sets.length > 0 || patch.labelIds !== undefined;
  // Cada cambio sube la versión: así quien trabajó sin red nota que otra persona tocó la tarea.
  if (changes) sets.push('version = version + 1');
  const rest: D1PreparedStatement[] = [];
  if (patch.labelIds !== undefined) {
    rest.push(...setItemLabelsStatements(db, 'task', id, patch.labelIds));
  }
  rest.push(
    ...eventStatements(db, id, actorId, nowIso, diffTask(before, patch)),
  );
  const guarded = expectedVersion !== undefined;
  const update =
    sets.length > 0
      ? db
          .prepare(
            `UPDATE tasks SET ${sets.join(', ')} WHERE id = ?${guarded ? ' AND version = ?' : ''}`,
          )
          .bind(...values, id, ...(guarded ? [expectedVersion] : []))
      : null;
  if (guarded && update) {
    // La comprobación y el cambio son una sola sentencia: dos cambios con la misma versión no pasan los dos.
    const result = await update.run();
    if (result.meta.changes === 0) return false;
    if (rest.length > 0) await db.batch(rest);
    return true;
  }
  const statements = update ? [update, ...rest] : rest;
  if (statements.length > 0) await db.batch(statements);
  return true;
}

export async function deleteTask(
  db: D1Database,
  task: Task,
  actorId: string,
  nowIso: string,
): Promise<void> {
  const id = task.id;
  await db.batch([
    ...eventStatements(db, id, actorId, nowIso, [
      { field: 'deleted', from: task.title, to: null },
    ]),
    db
      .prepare("DELETE FROM item_labels WHERE kind = 'task' AND item_id = ?")
      .bind(id),
    db
      .prepare(
        "UPDATE comments SET text = NULL WHERE entity_kind = 'task' AND entity_id = ?",
      )
      .bind(id),
    db.prepare('DELETE FROM tasks WHERE id = ?').bind(id),
  ]);
}

type CommentRow = {
  id: string;
  task_id: string;
  author_id: string;
  author_name: string;
  author_municipality: string | null;
  author_avatar_at: string | null;
  text: string | null;
  parent_id: string | null;
  resolved_at: string | null;
  resolved_by_name: string | null;
  created_at: string;
  edited_at: string | null;
};

function toComment(row: CommentRow): TaskComment {
  return {
    id: row.id,
    taskId: row.task_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorMunicipality: row.author_municipality,
    authorAvatarAt: row.author_avatar_at,
    text: row.text,
    parentId: row.parent_id,
    resolved: row.resolved_at !== null,
    resolvedAt: row.resolved_at,
    resolvedByName: row.resolved_by_name,
    createdAt: row.created_at,
    editedAt: row.edited_at,
  };
}

const COMMENT_SELECT = `
  SELECT c.id, c.entity_id AS task_id, c.reviewer_id AS author_id, r.name AS author_name,
         r.municipality AS author_municipality, av.updated_at AS author_avatar_at,
         c.text, c.created_at, c.edited_at, c.parent_id, c.resolved_at,
         (SELECT rb.name FROM audit_events a JOIN reviewers rb ON rb.id = a.actor_id
           WHERE a.entity_kind = 'task' AND a.entity_id = c.entity_id
             AND a.field = 'comment_resolved' AND a.to_value = c.id
           ORDER BY a.rowid DESC LIMIT 1) AS resolved_by_name
  FROM comments c
  JOIN reviewers r ON r.id = c.reviewer_id
  LEFT JOIN avatars av ON av.reviewer_id = c.reviewer_id`;

/** Los comentarios de la tarea, del más antiguo al más reciente. */
export async function listTaskComments(
  db: D1Database,
  taskId: string,
): Promise<TaskComment[]> {
  const { results } = await db
    .prepare(
      `${COMMENT_SELECT} WHERE c.entity_kind = 'task' AND c.entity_id = ? ORDER BY c.created_at, c.id`,
    )
    .bind(taskId)
    .all<CommentRow>();
  return results.map(toComment);
}

export async function findTaskComment(
  db: D1Database,
  id: string,
): Promise<TaskComment | null> {
  const row = await db
    .prepare(`${COMMENT_SELECT} WHERE c.entity_kind = 'task' AND c.id = ?`)
    .bind(id)
    .first<CommentRow>();
  return row ? toComment(row) : null;
}

export async function insertTaskComment(
  db: D1Database,
  comment: {
    id: string;
    taskId: string;
    parentId: string | null;
    authorId: string;
    text: string;
  },
  nowIso: string,
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO comments (id, entity_kind, entity_id, parent_id, reviewer_id, text, created_at) VALUES (?, 'task', ?, ?, ?, ?, ?)",
    )
    .bind(
      comment.id,
      comment.taskId,
      comment.parentId,
      comment.authorId,
      comment.text,
      nowIso,
    )
    .run();
}

/** Cambia el texto de un comentario y anota cuándo. */
export async function updateTaskComment(
  db: D1Database,
  id: string,
  text: string,
  nowIso: string,
): Promise<void> {
  await db
    .prepare('UPDATE comments SET text = ?, edited_at = ? WHERE id = ?')
    .bind(text, nowIso, id)
    .run();
}

export async function deleteTaskComment(
  db: D1Database,
  id: string,
): Promise<void> {
  await db
    .prepare('UPDATE comments SET text = NULL WHERE id = ?')
    .bind(id)
    .run();
}

/** Las personas con acceso, para elegir a quién asignar una tarea. */
export async function listAssignablePeople(
  db: D1Database,
): Promise<TaskPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.name, r.municipality, av.updated_at AS avatarAt
       FROM reviewers r LEFT JOIN avatars av ON av.reviewer_id = r.id
       WHERE r.revoked_at IS NULL ORDER BY r.name`,
    )
    .all<TaskPerson>();
  return results;
}
