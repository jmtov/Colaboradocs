import {
  can,
  canDeleteTask,
  canManageTask,
  managesTaskLabels,
  type Task,
  type TaskViewer,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { onMount } from 'solid-js';

/** Un id que no es de nadie: sirve para preguntar si se puede pasar la tarea «a otra persona». */
const OTHER_PERSON = '\u0000other';

/**
 * Lo que puede hacer quien entró con las tareas: crear, editar, marcar, tomar, reasignar y borrar. Es el único
 * sitio de la web que pregunta a `review-core`; las pantallas lo usan y nadie decide a mano. Pide una vez
 * dónde cuida la persona las tareas (`label:tasks`), porque de eso depende lo que ve en las tareas de esa etiqueta.
 */
export function useTaskPermissions() {
  const review = useReview();

  onMount(() => void review.tasks.loadManagedLabels());

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;
  const managedLabelIds = () => review.tasks.managedLabelIds() ?? [];

  /** La persona con las etiquetas que cuida: lo que `review-core` necesita para decidir. */
  function viewer(): TaskViewer | undefined {
    const reviewer = me();
    return reviewer
      ? { ...reviewer, managedLabelIds: managedLabelIds() }
      : undefined;
  }

  /** ¿Puede asignar tareas a otra persona, o dejarlas sin asignar, con estas etiquetas? Si no hay etiquetas aún, ¿en alguna? */
  function canAssignOthers(labelIds?: readonly string[]): boolean {
    const current = viewer();
    if (!current) return false;
    if (can(current, 'tasks:assign')) return true;
    return labelIds === undefined
      ? managedLabelIds().length > 0
      : managesTaskLabels(current, labelIds);
  }

  function canChange(task: Task): boolean {
    const current = viewer();
    return current
      ? canManageTask(current, task, { title: task.title })
      : false;
  }
  function canToggle(task: Task): boolean {
    const current = viewer();
    return current ? canManageTask(current, task, { done: true }) : false;
  }
  function canRemove(task: Task): boolean {
    const current = viewer();
    return current ? canDeleteTask(current, task) : false;
  }
  /** Tomarla: asignársela a sí misma lo puede cualquier persona (y no, si ya la tiene). */
  function canAssignMe(task: Task): boolean {
    const current = viewer();
    return current
      ? task.assigneeId !== current.id &&
          canManageTask(current, task, { assigneeId: current.id })
      : false;
  }
  /** Pasarla a otra persona (o a nadie): quien la tiene, quien cuida su etiqueta o un admin. */
  function canReassign(task: Task): boolean {
    const current = viewer();
    return current
      ? canManageTask(current, task, { assigneeId: OTHER_PERSON })
      : false;
  }
  /** ¿Cuida esta etiqueta (o es admin)? Gestiona su lista de tareas. */
  function managesLabel(labelId: string): boolean {
    return me()?.isAdmin === true || managedLabelIds().includes(labelId);
  }

  return {
    me,
    viewer,
    canAssignOthers,
    canChange,
    canToggle,
    canRemove,
    canAssignMe,
    canReassign,
    managesLabel,
  };
}
