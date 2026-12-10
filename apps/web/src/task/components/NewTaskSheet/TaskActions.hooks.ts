import {
  canDeleteTask,
  canManageTask,
  type NewTask,
  type Task,
  type TaskPatch,
  type TaskStatus,
  todayIso,
} from '@colaboradocs/review-core';
import { useOverlay, useReview } from '@colaboradocs/review-ui';
import AssigneeSheet from '@/task/components/AssigneeSheet/AssigneeSheet';
import NewTaskSheet from '@/task/components/NewTaskSheet/NewTaskSheet';
import TaskDetailSheet from '@/task/components/TaskDetailSheet/TaskDetailSheet';

type CreateOptions = {
  /** Documento preseleccionado. */
  documentId?: string;
  /** El documento ya está dado: no se muestra el selector. */
  documentLocked?: boolean;
};

/** Crear, editar, marcar y borrar tareas desde cualquier pantalla: se guardan al instante. */
export function useTaskActions() {
  const review = useReview();
  const overlay = useOverlay();

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;
  const isAdmin = () => me()?.isAdmin === true;
  const today = () => todayIso(new Date());

  /** Quién puede qué lo decide `review-core`; aquí solo se pregunta con un cambio de ejemplo de cada tipo. */
  function canChange(task: Task): boolean {
    const reviewer = me();
    return reviewer
      ? canManageTask(reviewer, task, { title: task.title })
      : false;
  }
  function canToggle(task: Task): boolean {
    const reviewer = me();
    return reviewer ? canManageTask(reviewer, task, { done: true }) : false;
  }
  function canRemove(task: Task): boolean {
    const reviewer = me();
    return reviewer ? canDeleteTask(reviewer, task) : false;
  }

  async function report(outcome: Promise<{ ok: boolean; message?: string }>) {
    const result = await outcome;
    if (!result.ok && result.message) review.flash(result.message);
  }

  async function create(options: CreateOptions = {}) {
    const reviewer = me();
    if (!reviewer) return;
    if (review.labels.labels().length === 0) await review.labels.load();
    const task = await overlay.sheet(NewTaskSheet, {
      documents: options.documentLocked ? [] : (review.documents() ?? []),
      people: isAdmin() ? review.tasks.people() : [],
      labels: review.labels.labels(),
      groups: review.labels.groups(),
      meId: reviewer.id,
      today: today(),
      documentId: options.documentId,
      documentLocked: options.documentLocked,
    });
    if (task) await report(review.tasks.create(task as NewTask));
  }

  async function edit(task: Task) {
    const reviewer = me();
    if (!reviewer) return;
    if (review.labels.labels().length === 0) await review.labels.load();
    const patch = await overlay.sheet(NewTaskSheet, {
      task,
      documents: [],
      people: isAdmin() ? review.tasks.people() : [],
      labels: review.labels.labels(),
      groups: review.labels.groups(),
      canSetStatus: canToggle(task),
      meId: reviewer.id,
      today: today(),
    });
    if (patch) await report(review.tasks.patch(task.id, patch as TaskPatch));
  }

  /** La información de la persona a cargo de la tarea. */
  async function openAssignee(task: Task) {
    if (task.assigneeId === null) return;
    await overlay.sheet(AssigneeSheet, { task });
  }

  /** El detalle de la tarea; «Editar» desde ahí abre el formulario. */
  async function open(task: Task) {
    // El detalle muestra cada etiqueta bajo el nombre de su grupo: hace falta el catálogo.
    if (review.labels.labels().length === 0) await review.labels.load();
    const result = await overlay.sheet(TaskDetailSheet, {
      task,
      catalog: review.labels.labels(),
      groups: review.labels.groups(),
      canEdit: canChange(task),
    });
    if (result === 'edit') await edit(task);
  }

  return {
    me,
    isAdmin,
    today,
    create: (options?: CreateOptions) => void create(options),
    edit: (task: Task) => void edit(task),
    open: (task: Task) => void open(task),
    openAssignee: (task: Task) => void openAssignee(task),
    toggle: (task: Task, done: boolean) =>
      void report(review.tasks.setDone(task.id, done)),
    setStatus: (task: Task, status: TaskStatus) =>
      void report(review.tasks.setStatus(task.id, status)),
    remove: (task: Task) => void report(review.tasks.remove(task.id)),
    /** Edita quien la creó o un admin. */
    canChange,
    /** Cambia el estado (o la marca hecha) quien la tiene o un admin. */
    canToggle,
    /** Borra quien la creó o un admin. */
    canRemove,
  };
}
