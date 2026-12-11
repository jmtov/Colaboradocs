import type {
  NewTask,
  Task,
  TaskComment,
  TaskPatch,
  TaskPerson,
  TaskStatus,
} from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import { ApiRequestError, type ReviewApi } from '../api/review.api';
import { describeTaskError } from './review.messages';

export type TaskOutcome = { ok: true } | { ok: false; message: string };

/** Las tareas de quien entró (y las del equipo, para verlas): cargar, crear, cambiar y borrar. */
export function createTasksStore(api: ReviewApi) {
  // null = todavía no se pidieron.
  const [tasks, setTasks] = createSignal<Task[] | null>(null);
  const [people, setPeople] = createSignal<TaskPerson[]>([]);
  const [failed, setFailed] = createSignal(false);
  // Las etiquetas donde la persona cuida las tareas (`label:tasks`); null = todavía no se pidieron.
  const [managedLabelIds, setManagedLabelIds] = createSignal<string[] | null>(
    null,
  );
  let managedRequested = false;
  // Las de todo el equipo (solo lectura); null = todavía no se pidieron.
  const [teamTasks, setTeamTasks] = createSignal<Task[] | null>(null);
  const [teamFailed, setTeamFailed] = createSignal(false);
  // Las tareas de un documento (las de todas las personas), mientras se mira uno.
  const [documentTasks, setDocumentTasks] = createSignal<Task[] | null>(null);
  let documentId: string | null = null;
  // Las tareas de una etiqueta, en el orden de su lista, mientras se mira su página.
  const [labelTasks, setLabelTasks] = createSignal<Task[] | null>(null);
  let labelId: string | null = null;

  async function load() {
    try {
      setTasks(await api.fetchMyTasks());
      setFailed(false);
    } catch (error) {
      const unauthorized =
        error instanceof ApiRequestError && error.status === 401;
      if (!unauthorized && tasks() === null) setFailed(true);
    }
  }

  async function loadTeam() {
    try {
      setTeamTasks(await api.fetchTeamTasks());
      setTeamFailed(false);
    } catch (error) {
      const unauthorized =
        error instanceof ApiRequestError && error.status === 401;
      if (!unauthorized && teamTasks() === null) setTeamFailed(true);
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
      if (labelId === id && labelTasks() === null) setLabelTasks([]);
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
      tasks() !== null ? load() : undefined,
      teamTasks() !== null ? loadTeam() : undefined,
      id !== null ? loadForDocument(id) : undefined,
      labelId !== null ? loadForLabel(labelId) : undefined,
    ]);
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
    setStatus: (id: string, status: TaskStatus) =>
      act(() => api.patchTask(id, { status })),
    create: (task: NewTask) => act(() => api.postTask(task)),
    patch: (id: string, patch: TaskPatch) =>
      act(() => api.patchTask(id, patch)),
    setDone: (id: string, done: boolean) =>
      act(() => api.patchTask(id, { done })),
    remove: (id: string) => act(() => api.deleteTask(id)),
    /** Los comentarios de una tarea (no se guardan en el store: los lleva la hoja que los muestra). */
    listComments: (taskId: string): Promise<TaskComment[]> =>
      api.fetchTaskComments(taskId),
    /** Comenta una tarea; devuelve el comentario o el motivo por el que no se pudo. */
    async addComment(
      taskId: string,
      text: string,
    ): Promise<
      { ok: true; comment: TaskComment } | { ok: false; message: string }
    > {
      try {
        return { ok: true, comment: await api.postTaskComment(taskId, text) };
      } catch (error) {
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
