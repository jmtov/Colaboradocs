import type { Label } from '../review/label.types';
import { labelIdsFrom } from '../review/label.utils';
import { isIsoDate } from '../shared/date.utils';
import { descriptionToText, parseDescription } from './description.utils';
import {
  MAX_BLOCKED_REASON_LENGTH,
  MAX_TASK_BATCH,
  MAX_TASK_COMMENT_LENGTH,
  MAX_TASK_ORDER,
  MAX_TASK_TITLE_LENGTH,
  TASK_STATUSES,
} from './task.constants';
import type {
  DueState,
  NewTask,
  Task,
  TaskGroup,
  TaskGroupKey,
  TaskLabelGroup,
  TaskPatch,
  TaskStatus,
  TaskStatusGroup,
} from './task.types';

const DOCUMENT_ID_PATTERN = /^[a-z0-9-]{1,64}$/;
const BLOCK_ID_PATTERN = /^[a-z0-9-]{1,100}$/;
const SOON_DAYS = 7;
const DAY_MS = 86_400_000;

export type TaskValidation<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

function checkTitle(value: unknown, errors: string[]): string | undefined {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push('Falta el título de la tarea.');
    return undefined;
  }
  const title = value.trim();
  if (title.length > MAX_TASK_TITLE_LENGTH) {
    errors.push(`El título pasa de ${MAX_TASK_TITLE_LENGTH} caracteres.`);
    return undefined;
  }
  return title;
}

/** La descripción validada (`null` si no hay texto), o `undefined` con el error anotado. */
function checkDescription(value: unknown, errors: string[]) {
  const parsed = parseDescription(value);
  if (parsed.ok) return parsed.value;
  errors.push(parsed.error);
  return undefined;
}

function checkId(
  value: unknown,
  pattern: RegExp,
  label: string,
  errors: string[],
): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !pattern.test(value)) {
    errors.push(`«${label}» no es válido.`);
    return undefined;
  }
  return value;
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return TASK_STATUSES.some((status) => status === value);
}

/** Valida y limpia lo que llega para crear una tarea. */
export function validateNewTask(input: unknown): TaskValidation<NewTask> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['La tarea tiene que ser un objeto.'] };
  }
  const raw = input as Record<string, unknown>;
  const errors: string[] = [];
  const title = checkTitle(raw.title, errors);
  if (
    raw.dueDate !== undefined &&
    raw.dueDate !== null &&
    !isIsoDate(raw.dueDate)
  )
    errors.push('La fecha tiene que ser AAAA-MM-DD.');
  const documentId = checkId(
    raw.documentId,
    DOCUMENT_ID_PATTERN,
    'documentId',
    errors,
  );
  const blockId = checkId(raw.blockId, BLOCK_ID_PATTERN, 'blockId', errors);
  if (blockId && !documentId) {
    errors.push('Un bloque necesita su documento.');
  }
  if (
    raw.assigneeId !== undefined &&
    raw.assigneeId !== null &&
    typeof raw.assigneeId !== 'string'
  ) {
    errors.push('«assigneeId» no es válido.');
  }
  const labelIds =
    raw.labelIds === undefined ? undefined : labelIdsFrom(raw.labelIds, errors);
  const description =
    raw.description === undefined
      ? undefined
      : checkDescription(raw.description, errors);
  if (raw.status !== undefined && !isTaskStatus(raw.status)) {
    errors.push('«status» tiene que ser todo, doing o done.');
  }
  if (errors.length > 0 || title === undefined) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      title,
      dueDate: isIsoDate(raw.dueDate) ? raw.dueDate : null,
      ...(raw.assigneeId === null ? { assigneeId: null } : {}),
      ...(typeof raw.assigneeId === 'string' && raw.assigneeId
        ? { assigneeId: raw.assigneeId }
        : {}),
      documentId: documentId ?? null,
      blockId: blockId ?? null,
      ...(labelIds && labelIds.length > 0 ? { labelIds } : {}),
      ...(description ? { description } : {}),
      ...(isTaskStatus(raw.status) ? { status: raw.status } : {}),
    },
  };
}

const TASK_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/** Reordenar la lista de tareas de una etiqueta: la etiqueta y los ids de sus tareas, en el orden pedido. */
export type TaskOrder = { labelId: string; taskIds: string[] };

/** Valida el cuerpo de reordenar: `{ labelId, taskIds }`, sin ids repetidos. */
export function validateTaskOrder(input: unknown): TaskValidation<TaskOrder> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Falta la etiqueta y las tareas.'] };
  }
  const raw = input as Record<string, unknown>;
  const errors: string[] = [];
  if (typeof raw.labelId !== 'string' || !TASK_ID_PATTERN.test(raw.labelId)) {
    errors.push('«labelId» no es válido.');
  }
  const ids = raw.taskIds;
  if (!Array.isArray(ids) || ids.length === 0) {
    errors.push('«taskIds» tiene que ser una lista con tareas.');
  } else if (ids.length > MAX_TASK_ORDER) {
    errors.push(`Se pueden ordenar hasta ${MAX_TASK_ORDER} tareas a la vez.`);
  } else if (
    !ids.every((id) => typeof id === 'string' && TASK_ID_PATTERN.test(id))
  ) {
    errors.push('«taskIds» trae un id que no es válido.');
  } else if (new Set(ids).size !== ids.length) {
    errors.push('«taskIds» trae una tarea repetida.');
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { labelId: raw.labelId as string, taskIds: ids as string[] },
  };
}

/** Valida el cuerpo de comentar una tarea: `{ text }`, con texto y sin pasarse del largo. */
export function validateTaskComment(
  input: unknown,
): TaskValidation<{ text: string }> {
  const raw =
    typeof input === 'object' && input !== null && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  if (typeof raw.text !== 'string' || !raw.text.trim()) {
    return { ok: false, errors: ['Falta el texto del comentario.'] };
  }
  const text = raw.text.trim();
  if (text.length > MAX_TASK_COMMENT_LENGTH) {
    return {
      ok: false,
      errors: [`El comentario pasa de ${MAX_TASK_COMMENT_LENGTH} caracteres.`],
    };
  }
  return { ok: true, value: { text } };
}

/** Valida un lote: `{ tasks: [...] }`. Todo o nada: un error en una tarea rechaza el lote, y cada error dice cuál. */
export function validateNewTasks(input: unknown): TaskValidation<NewTask[]> {
  const list =
    typeof input === 'object' && input !== null
      ? (input as Record<string, unknown>).tasks
      : undefined;
  if (!Array.isArray(list) || list.length === 0) {
    return {
      ok: false,
      errors: ['«tasks» tiene que ser una lista con tareas.'],
    };
  }
  if (list.length > MAX_TASK_BATCH) {
    return {
      ok: false,
      errors: [`Un lote admite hasta ${MAX_TASK_BATCH} tareas.`],
    };
  }
  const errors: string[] = [];
  const tasks: NewTask[] = [];
  list.forEach((item, index) => {
    const checked = validateNewTask(item);
    if (checked.ok) tasks.push(checked.value);
    else {
      for (const error of checked.errors) {
        errors.push(`Tarea ${index + 1}: ${error}`);
      }
    }
  });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: tasks };
}

/** Valida y limpia los cambios a una tarea; al menos uno. */
/**
 * La versión de la tarea que vio quien manda el cambio (`expectedVersion`), si la manda. Sin ella el
 * cambio se aplica como siempre (el último gana). Con ella, el servidor responde 409 si ya no es esa.
 */
export function readExpectedVersion(
  input: unknown,
): TaskValidation<number | undefined> {
  const raw =
    typeof input === 'object' && input !== null
      ? (input as Record<string, unknown>).expectedVersion
      : undefined;
  if (raw === undefined) return { ok: true, value: undefined };
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1) {
    return { ok: true, value: raw };
  }
  return {
    ok: false,
    errors: ['«expectedVersion» tiene que ser un entero desde 1.'],
  };
}

export function validateTaskPatch(input: unknown): TaskValidation<TaskPatch> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Los cambios tienen que ser un objeto.'] };
  }
  const raw = input as Record<string, unknown>;
  const errors: string[] = [];
  const patch: TaskPatch = {};
  if (raw.done !== undefined) {
    if (typeof raw.done === 'boolean') patch.done = raw.done;
    else errors.push('«done» tiene que ser verdadero o falso.');
  }
  if (raw.status !== undefined) {
    if (isTaskStatus(raw.status)) patch.status = raw.status;
    else errors.push('«status» tiene que ser todo, doing o done.');
  }
  if (patch.done !== undefined && patch.status !== undefined) {
    if ((patch.status === 'done') !== patch.done) {
      errors.push('«done» y «status» no coinciden.');
    }
  }
  if (raw.labelIds !== undefined) {
    const labelIds = labelIdsFrom(raw.labelIds, errors);
    if (labelIds !== undefined) patch.labelIds = labelIds;
  }
  if (raw.title !== undefined) {
    const title = checkTitle(raw.title, errors);
    if (title !== undefined) patch.title = title;
  }
  if (raw.description !== undefined) {
    const description = checkDescription(raw.description, errors);
    if (description !== undefined) patch.description = description;
  }
  if (raw.dueDate !== undefined) {
    if (raw.dueDate === null) patch.dueDate = null;
    else if (isIsoDate(raw.dueDate)) patch.dueDate = raw.dueDate;
    else errors.push('La fecha tiene que ser AAAA-MM-DD.');
  }
  if (raw.blockedReason !== undefined) {
    if (raw.blockedReason === null) patch.blockedReason = null;
    else if (typeof raw.blockedReason !== 'string') {
      errors.push('«blockedReason» tiene que ser texto.');
    } else if (raw.blockedReason.trim().length > MAX_BLOCKED_REASON_LENGTH) {
      errors.push(
        `El motivo del bloqueo pasa de ${MAX_BLOCKED_REASON_LENGTH} caracteres.`,
      );
    } else {
      // Un motivo vacío quita el bloqueo.
      patch.blockedReason = raw.blockedReason.trim() || null;
    }
  }
  if (raw.assigneeId !== undefined) {
    if (raw.assigneeId === null) {
      patch.assigneeId = null;
    } else if (typeof raw.assigneeId === 'string' && raw.assigneeId) {
      patch.assigneeId = raw.assigneeId;
    } else {
      errors.push('«assigneeId» no es válido.');
    }
  }
  for (const [key, pattern, label] of [
    ['documentId', DOCUMENT_ID_PATTERN, 'documentId'],
    ['blockId', BLOCK_ID_PATTERN, 'blockId'],
  ] as const) {
    const value = raw[key];
    if (value === undefined) continue;
    if (value === null) patch[key] = null;
    else if (typeof value === 'string' && pattern.test(value))
      patch[key] = value;
    else errors.push(`«${label}» no es válido.`);
  }
  if (patch.documentId === null && typeof patch.blockId === 'string') {
    errors.push('Un bloque necesita su documento.');
  }
  if (errors.length === 0 && Object.keys(patch).length === 0) {
    errors.push('No hay nada que cambiar.');
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: patch };
}

/** El estado al que lleva un cambio (`status`, o `done` como atajo), o `undefined` si no lo toca. */
export function statusOfPatch(
  patch: Pick<TaskPatch, 'done' | 'status'>,
): TaskStatus | undefined {
  if (patch.status !== undefined) return patch.status;
  if (patch.done === undefined) return undefined;
  return patch.done ? 'done' : 'todo';
}

/** Los cambios que pueden esperar en la cola sin red: no tocan a otra persona, otro documento ni etiquetas (hace falta el servidor para resolverlos). */
const QUEUEABLE_PATCH_KEYS = [
  'done',
  'status',
  'title',
  'description',
  'dueDate',
  'blockedReason',
] as const;

/** ¿Este cambio puede hacerse sin red y enviarse después? Vacío no cuenta. */
export function isQueueableTaskPatch(patch: TaskPatch): boolean {
  const keys = Object.keys(patch).filter(
    (key) => patch[key as keyof TaskPatch] !== undefined,
  );
  return (
    keys.length > 0 &&
    keys.every((key) =>
      (QUEUEABLE_PATCH_KEYS as readonly string[]).includes(key),
    )
  );
}

/**
 * La tarea tal como quedaría con ese cambio, sin tocar la original: lo que se ve mientras el cambio espera
 * en la cola. Solo entiende los cambios de `isQueueableTaskPatch`; el resto lo ignora. `nowIso` es el cierre
 * si el cambio la marca hecha (el servidor pone el suyo al recibirlo). No sube `version`: eso lo decide el servidor.
 */
export function applyTaskPatch(
  task: Task,
  patch: TaskPatch,
  nowIso: string,
): Task {
  const next: Task = { ...task };
  const status = statusOfPatch(patch);
  if (status !== undefined) {
    next.status = status;
    // Una tarea que ya estaba hecha conserva su fecha de cierre al volver a marcarse hecha.
    next.doneAt = status === 'done' ? (task.doneAt ?? nowIso) : null;
  }
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.description !== undefined) {
    next.description = patch.description;
    next.descriptionText = descriptionToText(patch.description);
  }
  if (patch.dueDate !== undefined) next.dueDate = patch.dueDate;
  if (patch.blockedReason !== undefined) {
    next.blockedReason = patch.blockedReason;
  }
  return next;
}

/** Qué tan cerca está la tarea de su fecha, respecto de `today` (AAAA-MM-DD). */
export function dueState(
  task: Pick<Task, 'dueDate' | 'doneAt'>,
  today: string,
): DueState {
  if (task.doneAt !== null) return 'done';
  if (task.dueDate === null) return 'undated';
  if (task.dueDate < today) return 'overdue';
  if (task.dueDate === today) return 'today';
  const days =
    (Date.parse(`${task.dueDate}T00:00:00Z`) -
      Date.parse(`${today}T00:00:00Z`)) /
    DAY_MS;
  return days <= SOON_DAYS ? 'soon' : 'later';
}

/** Primero las pendientes, por fecha (y por creación); después las hechas, las más recientes primero. */
export function compareTasks(a: Task, b: Task): number {
  if ((a.doneAt === null) !== (b.doneAt === null)) {
    return a.doneAt === null ? -1 : 1;
  }
  if (a.doneAt !== null && b.doneAt !== null) {
    return b.doneAt.localeCompare(a.doneAt);
  }
  // Sin fecha, al final de las pendientes.
  if ((a.dueDate === null) !== (b.dueDate === null)) {
    return a.dueDate === null ? 1 : -1;
  }
  return (
    (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

const GROUP_OF: Record<DueState, TaskGroupKey> = {
  overdue: 'overdue',
  today: 'week',
  soon: 'week',
  later: 'later',
  undated: 'undated',
  done: 'done',
};
const GROUP_ORDER: TaskGroupKey[] = [
  'overdue',
  'week',
  'later',
  'undated',
  'done',
];

/** `keepEmpty`: devuelve también los grupos sin tareas (las columnas de un tablero se ven aunque estén vacías). */
export type GroupOptions = {
  keepEmpty?: boolean;
  /** Solo al agrupar por estado: el orden de los grupos (por defecto, en curso, por hacer, hechas). */
  order?: TaskStatus[];
};

/** Las tareas ordenadas y repartidas en vencidas, de esta semana, más adelante y hechas (sin grupos vacíos, salvo con `keepEmpty`). */
export function groupTasks(
  tasks: Task[],
  today: string,
  options: GroupOptions = {},
): TaskGroup[] {
  const sorted = [...tasks].sort(compareTasks);
  const groups = GROUP_ORDER.map((key) => ({
    key,
    tasks: sorted.filter((task) => GROUP_OF[dueState(task, today)] === key),
  }));
  return options.keepEmpty
    ? groups
    : groups.filter((group) => group.tasks.length > 0);
}

const STATUS_ORDER: TaskStatus[] = ['doing', 'todo', 'done'];

/** Las tareas repartidas por estado: en curso, por hacer y hechas (sin grupos vacíos), cada uno por fecha. */
export function groupTasksByStatus(
  tasks: Task[],
  options: GroupOptions = {},
): TaskStatusGroup[] {
  const sorted = [...tasks].sort(compareTasks);
  const groups = (options.order ?? STATUS_ORDER).map((status) => ({
    status,
    tasks: sorted.filter((task) => task.status === status),
  }));
  return options.keepEmpty
    ? groups
    : groups.filter((group) => group.tasks.length > 0);
}

/**
 * Las tareas repartidas por etiqueta, en el orden de `order` (el catálogo); al final, las que no llevan ninguna.
 * Una tarea con varias etiquetas sale en cada una. Sin grupos vacíos; dentro de cada uno, por fecha.
 */
export function groupTasksByLabel(
  tasks: Task[],
  order: Label[],
  options: GroupOptions = {},
): TaskLabelGroup[] {
  const sorted = [...tasks].sort(compareTasks);
  const groups: TaskLabelGroup[] = order.map((label) => ({
    label,
    tasks: sorted.filter((task) =>
      task.labels.some((item) => item.id === label.id),
    ),
  }));
  groups.push({
    label: null,
    // Una etiqueta que ya no está en el catálogo cuenta como ninguna: la tarea no se pierde.
    tasks: sorted.filter(
      (task) =>
        !task.labels.some((item) => order.some((o) => o.id === item.id)),
    ),
  });
  return options.keepEmpty
    ? groups
    : groups.filter((group) => group.tasks.length > 0);
}
