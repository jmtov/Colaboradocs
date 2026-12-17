import {
  applyTaskPatch,
  isQueueableTaskPatch,
  type NewTask,
  type Task,
  type TaskComment,
  type TaskPatch,
  type TaskPerson,
  type TaskStatus,
} from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import { ApiRequestError, type ReviewApi } from '../api/review.api';
import type { createSyncStore, SyncOp } from './createSyncStore';
import { describeTaskError } from './review.messages';

export type TaskOutcome =
  | {
      ok: true /** El cambio quedó en la cola: se envía al volver la red. */;
      queued?: true;
    }
  | { ok: false; message: string };

type SyncStore = ReturnType<typeof createSyncStore>;

const SAVE_FAILED = 'No se pudo guardar el cambio en este dispositivo.';

/** Sin red: el navegador lo dice, o la petición no llegó. */
function isOffline(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === 'network';
}

function browserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Las tareas de quien entró (y las del equipo, para verlas): cargar, crear, cambiar y borrar. */
export function createTasksStore(api: ReviewApi, sync?: SyncStore) {
  // null = todavía no se pidieron.
  const [rawTasks, setTasks] = createSignal<Task[] | null>(null);
  const [people, setPeople] = createSignal<TaskPerson[]>([]);
  const [failed, setFailed] = createSignal(false);
  // Las etiquetas donde la persona cuida las tareas (`label:tasks`); null = todavía no se pidieron.
  const [managedLabelIds, setManagedLabelIds] = createSignal<string[] | null>(
    null,
  );
  let managedRequested = false;
  // Las de todo el equipo (solo lectura); null = todavía no se pidieron.
  const [rawTeamTasks, setTeamTasks] = createSignal<Task[] | null>(null);
  const [teamFailed, setTeamFailed] = createSignal(false);
  // Las tareas de un documento (las de todas las personas), mientras se mira uno.
  const [rawDocumentTasks, setDocumentTasks] = createSignal<Task[] | null>(
    null,
  );
  let documentId: string | null = null;
  // Las tareas de una etiqueta, en el orden de su lista, mientras se mira su página.
  const [rawLabelTasks, setLabelTasks] = createSignal<Task[] | null>(null);
  let labelId: string | null = null;

  async function load() {
    try {
      setTasks(await api.fetchMyTasks());
      setFailed(false);
    } catch (error) {
      const unauthorized =
        error instanceof ApiRequestError && error.status === 401;
      if (!unauthorized && rawTasks() === null) setFailed(true);
    }
  }

  async function loadTeam() {
    try {
      setTeamTasks(await api.fetchTeamTasks());
      setTeamFailed(false);
    } catch (error) {
      const unauthorized =
        error instanceof ApiRequestError && error.status === 401;
      if (!unauthorized && rawTeamTasks() === null) setTeamFailed(true);
    }
  }

  /**
   * Las tareas de un documento; mientras haya uno abierto, cada cambio las vuelve a pedir.
   * Solo se vacían al cambiar de documento: al recargar el mismo se conservan hasta que
   * llegan las nuevas. Vaciarlas encoge la página y el navegador mueve el scroll.
   */
  async function loadForDocument(id: string) {
    if (documentId !== id) setDocumentTasks(null);
    documentId = id;
    try {
      const fetched = await api.fetchDocumentTasks(id);
      if (documentId === id) setDocumentTasks(fetched);
    } catch {
      if (documentId === id) setDocumentTasks([]);
    }
  }

  /** Las tareas de una etiqueta, en el orden de su lista; mientras se mire una, cada cambio las vuelve a pedir. */
  async function loadForLabel(id: string) {
    if (labelId !== id) setLabelTasks(null);
    labelId = id;
    try {
      const fetched = await api.fetchLabelTasks(id);
      if (labelId === id) setLabelTasks(fetched);
    } catch {
      if (labelId === id && rawLabelTasks() === null) setLabelTasks([]);
    }
  }

  /** Las personas a quienes se puede asignar; una sola vez basta, la lista casi no cambia. */
  async function loadPeople() {
    try {
      setPeople(await api.fetchTaskPeople());
    } catch {
      // Sin la lista el selector queda con quien crea la tarea; no es crítico.
    }
  }

  /** Dónde cuida las tareas quien entró; se pide una sola vez (cambia cuando un admin le asigna un rol: al recargar). */
  async function loadManagedLabels() {
    if (managedRequested) return;
    managedRequested = true;
    try {
      setManagedLabelIds(await api.fetchManagedLabelIds());
    } catch {
      // Sin la lista no se muestran las acciones extra; el servidor decide igual.
      managedRequested = false;
    }
  }

  /** Vuelve a pedir lo que ya se había cargado: mis tareas, las del equipo y las del documento abierto. */
  async function reload() {
    const id = documentId;
    await Promise.all([
      rawTasks() !== null ? load() : undefined,
      rawTeamTasks() !== null ? loadTeam() : undefined,
      id !== null ? loadForDocument(id) : undefined,
      labelId !== null ? loadForLabel(labelId) : undefined,
    ]);
  }

  /** Los cambios de tareas que esperan en la cola, por tarea y en orden. */
  function waitingPatches(taskId: string) {
    if (!sync) return [];
    return sync
      .waiting()
      .map((entry) => entry.payload)
      .filter(
        (op): op is Extract<SyncOp, { kind: 'task.patch' }> =>
          op.kind === 'task.patch' && op.taskId === taskId,
      );
  }

  /** La lista con los cambios que esperan en la cola ya puestos; sin ninguno, la misma lista. */
  function withPending(list: Task[] | null): Task[] | null {
    if (!list || !sync || sync.waiting().length === 0) return list;
    const now = new Date().toISOString();
    return list.map((task) =>
      waitingPatches(task.id).reduce(
        (current, op) => applyTaskPatch(current, op.patch, now),
        task,
      ),
    );
  }

  const tasks = () => withPending(rawTasks());
  const teamTasks = () => withPending(rawTeamTasks());
  const documentTasks = () => withPending(rawDocumentTasks());
  const labelTasks = () => withPending(rawLabelTasks());

  /** ¿Esta tarea tiene un cambio esperando en la cola? */
  function isPending(taskId: string): boolean {
    return waitingPatches(taskId).length > 0;
  }

  function findTask(id: string): Task | undefined {
    const lists = [
      rawTasks(),
      rawTeamTasks(),
      rawDocumentTasks(),
      rawLabelTasks(),
    ];
    for (const list of lists) {
      const found = list?.find((task) => task.id === id);
      if (found) return found;
    }
    return undefined;
  }

  /**
   * Cambia una tarea. Un cambio simple (estado, título, descripción, fecha, bloqueo) que no llega por falta
   * de red se guarda en la cola y se ve ya puesto; el resto (asignar, etiquetas, documento) necesita al servidor.
   */
  async function writePatch(
    id: string,
    patch: TaskPatch,
  ): Promise<TaskOutcome> {
    if (!sync || !isQueueableTaskPatch(patch)) {
      return act(() => api.patchTask(id, patch));
    }
    // La versión que se vio al cambiar: así el servidor avisa si otra persona la tocó mientras se esperaba.
    const known = findTask(id);
    const version = known?.version ?? null;
    const op: SyncOp = {
      kind: 'task.patch',
      taskId: id,
      patch,
      version,
      ...(known ? { label: known.title } : {}),
    };

    async function enqueue(key?: string): Promise<TaskOutcome> {
      try {
        await sync?.queue(op, key);
        return { ok: true, queued: true };
      } catch {
        return { ok: false, message: SAVE_FAILED };
      }
    }

    // Con algo esperando sobre esta tarea (o sin red), este cambio se pone detrás para no adelantarse.
    if (sync.hasGroup(`task:${id}`) || browserOffline()) return enqueue();
    const key = sync.newId();
    try {
      await api.patchTask(id, patch, { idempotencyKey: key });
      await reload();
      return { ok: true };
    } catch (error) {
      if (isOffline(error)) return enqueue(key);
      const message = describeTaskError(error);
      await reload();
      return { ok: false, message };
    }
  }

  const [revision, setRevision] = createSignal(0);

  /** Los comentarios de la cola para una tarea, tal como los escribió quien los hizo. */
  function pendingComments(taskId: string) {
    if (!sync) return [];
    return sync
      .waiting()
      .filter(
        (entry) =>
          entry.payload.kind === 'task.comment' &&
          entry.payload.taskId === taskId,
      )
      .map((entry) => ({
        id: entry.id,
        text: entry.payload.kind === 'task.comment' ? entry.payload.text : '',
        parentId:
          entry.payload.kind === 'task.comment'
            ? (entry.payload.parentId ?? null)
            : null,
        createdAt: new Date(entry.createdAt).toISOString(),
      }));
  }

  /** Corre una acción sobre las tareas; si falla, devuelve el motivo y recarga la lista real. */
  async function act(action: () => Promise<unknown>): Promise<TaskOutcome> {
    try {
      await action();
      await reload();
      return { ok: true };
    } catch (error) {
      const message = describeTaskError(error);
      await reload();
      return { ok: false, message };
    }
  }

  return {
    tasks,
    teamTasks,
    teamFailed,
    documentTasks,
    labelTasks,
    people,
    managedLabelIds,
    failed,
    load,
    loadTeam,
    loadForDocument,
    loadForLabel,
    loadPeople,
    loadManagedLabels,
    reload,
    setStatus: (id: string, status: TaskStatus) => writePatch(id, { status }),
    create: (task: NewTask) => act(() => api.postTask(task)),
    patch: (id: string, patch: TaskPatch) => writePatch(id, patch),
    setDone: (id: string, done: boolean) => writePatch(id, { done }),
    isPending,
    pendingComments,
    remove: (id: string) => act(() => api.deleteTask(id)),
    /** Los comentarios de una tarea (no se guardan en el store: los lleva la hoja que los muestra). */
    listComments: (taskId: string): Promise<TaskComment[]> =>
      api.fetchTaskComments(taskId),
    /**
     * Comenta una tarea; devuelve el comentario, o `queued` si quedó en la cola (sin red: se ve en
     * `pendingComments` y se envía al volver), o el motivo por el que no se pudo.
     */
    async addComment(
      taskId: string,
      text: string,
      parentId: string | null = null,
    ): Promise<
      | { ok: true; comment: TaskComment }
      | { ok: true; queued: true }
      | { ok: false; message: string }
    > {
      const known = findTask(taskId);
      const op: SyncOp = {
        kind: 'task.comment',
        taskId,
        text,
        ...(parentId ? { parentId } : {}),
        ...(known ? { label: known.title } : {}),
      };
      async function enqueue(key?: string) {
        try {
          await sync?.queue(op, key);
          return { ok: true, queued: true } as const;
        } catch {
          return { ok: false, message: SAVE_FAILED } as const;
        }
      }
      if (!sync) {
        try {
          return {
            ok: true,
            comment: await api.postTaskComment(taskId, text, {}, parentId),
          };
        } catch (error) {
          return { ok: false, message: describeTaskError(error) };
        }
      }
      // Comentarios ya esperando (o sin red): este va detrás, para que se lean en el orden en que se escribieron.
      if (pendingComments(taskId).length > 0 || browserOffline()) {
        return enqueue();
      }
      const key = sync.newId();
      try {
        return {
          ok: true,
          comment: await api.postTaskComment(
            taskId,
            text,
            { idempotencyKey: key },
            parentId,
          ),
        };
      } catch (error) {
        if (isOffline(error)) return enqueue(key);
        return { ok: false, message: describeTaskError(error) };
      }
    },
    async editComment(
      taskId: string,
      commentId: string,
      text: string,
    ): Promise<
      { ok: true; comment: TaskComment } | { ok: false; message: string }
    > {
      try {
        return {
          ok: true,
          comment: await api.patchTaskComment(taskId, commentId, text),
        };
      } catch (error) {
        return { ok: false, message: describeTaskError(error) };
      }
    },
    async setCommentResolved(
      taskId: string,
      commentId: string,
      resolved: boolean,
    ): Promise<TaskOutcome> {
      try {
        await api.setTaskCommentResolved(taskId, commentId, resolved);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: describeTaskError(error) };
      }
    },
    /** Sube con cada aviso en vivo de tareas: quien muestra comentarios los vuelve a pedir. */
    revision,
    noteChange: () => setRevision((value) => value + 1),
    async removeComment(
      taskId: string,
      commentId: string,
    ): Promise<TaskOutcome> {
      try {
        await api.deleteTaskComment(taskId, commentId);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: describeTaskError(error) };
      }
    },
    /** Deja la lista de la etiqueta en ese orden. */
    reorder: (labelId: string, taskIds: string[]) =>
      act(() => api.putTaskOrder(labelId, taskIds)),
  };
}
