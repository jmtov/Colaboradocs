import {
  can,
  isTaskStatus,
  managesTaskLabels,
  type NewTask,
  type TaskStatus,
  type TaskViewer,
} from '@colaboradocs/review-core';
import { missingLabelIds } from '@/shared/label.queries';
import {
  documentExists,
  isActiveReviewer,
  type TaskFilter,
} from '@/task/task.queries';

/** Una tarea lista para insertar, o por qué no se puede. */
export type ResolvedTask =
  | { ok: true; task: NewTask & { assigneeId: string | null } }
  | { ok: false; code: 'forbidden' | 'invalid_request'; details?: string[] };

/** Respuestas de las comprobaciones contra la base, que un lote repite para las mismas personas y documentos. */
export type TaskLookups = {
  people: Map<string, Promise<boolean>>;
  documents: Map<string, Promise<boolean>>;
};

export function newTaskLookups(): TaskLookups {
  return { people: new Map(), documents: new Map() };
}

function once(
  cache: Map<string, Promise<boolean>>,
  key: string,
  check: () => Promise<boolean>,
): Promise<boolean> {
  const cached = cache.get(key);
  if (cached) return cached;
  const result = check();
  cache.set(key, result);
  return result;
}

/**
 * Las reglas de crear una tarea, las mismas para una sola y para un lote: sin `assigneeId` es
 * de quien la crea (y `null`, de nadie); asignar a otra persona, o a nadie, es de quien tiene `tasks:assign` o
 * cuida alguna de las etiquetas de la tarea (`label:tasks`); la persona tiene que seguir con acceso, y el
 * documento y las etiquetas, existir.
 */
export async function resolveNewTask(
  db: D1Database,
  reviewer: TaskViewer,
  input: NewTask,
  lookups: TaskLookups = newTaskLookups(),
): Promise<ResolvedTask> {
  // Sin `assigneeId`, a quien la crea; `null`, a nadie.
  const assigneeId =
    input.assigneeId === undefined ? reviewer.id : input.assigneeId;
  if (
    assigneeId !== reviewer.id &&
    !can(reviewer, 'tasks:assign') &&
    !managesTaskLabels(reviewer, input.labelIds ?? [])
  ) {
    return { ok: false, code: 'forbidden' };
  }
  if (
    assigneeId !== null &&
    !(await once(lookups.people, assigneeId, () =>
      isActiveReviewer(db, assigneeId),
    ))
  ) {
    return {
      ok: false,
      code: 'invalid_request',
      details: ['Esa persona no existe o ya no tiene acceso.'],
    };
  }
  const documentId = input.documentId;
  if (
    documentId &&
    !(await once(lookups.documents, documentId, () =>
      documentExists(db, documentId),
    ))
  ) {
    return {
      ok: false,
      code: 'invalid_request',
      details: ['Ese documento no existe.'],
    };
  }
  const labelIds = input.labelIds ?? [];
  if ((await missingLabelIds(db, labelIds)).length > 0) {
    return {
      ok: false,
      code: 'invalid_request',
      details: ['Alguna etiqueta no existe.'],
    };
  }
  return { ok: true, task: { ...input, assigneeId } };
}

const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/** Lo que filtra `GET /tasks`: `document`, `label` y `status` (uno o varios separados por coma). */
export function parseTaskFilter(query: {
  document?: string;
  label?: string;
  status?: string;
}): { ok: true; filter: TaskFilter } | { ok: false; details: string[] } {
  const filter: TaskFilter = {};
  const details: string[] = [];
  if (query.document !== undefined) {
    if (ID_PATTERN.test(query.document)) filter.documentId = query.document;
    else details.push('«document» no es válido.');
  }
  if (query.label !== undefined) {
    if (ID_PATTERN.test(query.label)) filter.labelId = query.label;
    else details.push('«label» no es válido.');
  }
  if (query.status !== undefined) {
    const statuses = query.status.split(',');
    if (statuses.every(isTaskStatus))
      filter.statuses = statuses as TaskStatus[];
    else details.push('«status» tiene que ser todo, doing o done.');
  }
  return details.length > 0 ? { ok: false, details } : { ok: true, filter };
}
