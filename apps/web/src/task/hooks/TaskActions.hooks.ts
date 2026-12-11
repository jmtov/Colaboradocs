import {
  canDeleteTask,
  canManageTask,
  type NewTask,
  type Task,
  type TaskPatch,
  type TaskStatus,
  todayIso,
} from '@colaboradocs/review-core';
import { useOverlay, useReview, useSnackbar } from '@colaboradocs/review-ui';
import { usePersonAvatar } from '@/person/person.hooks';
import { personItems } from '@/person/person.utils';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import AssigneeSheet, {
  assigneeOf,
  type PersonInfo,
} from '@/task/components/AssigneeSheet/AssigneeSheet';
import TaskDetailSheet from '@/task/components/TaskDetailSheet/TaskDetailSheet';
import TaskFormSheet from '@/task/components/TaskFormSheet/TaskFormSheet';

type CreateOptions = {
  /** Documento preseleccionado. */
  documentId?: string;
  /** El documento ya está dado: no se muestra el selector. */
  documentLocked?: boolean;
};

/** Un id que no es de nadie: sirve para preguntar si se puede pasar la tarea «a otra persona». */
const OTHER_PERSON = '\u0000other';

/** Crear, editar, marcar y borrar tareas desde cualquier pantalla: se guardan al instante. */
export function useTaskActions() {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();
  const avatarOf = usePersonAvatar();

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

  /** Tomarla: asignársela a sí misma lo puede cualquier persona (y no, si ya la tiene). */
  function canAssignMe(task: Task): boolean {
    const reviewer = me();
    return reviewer
      ? task.assigneeId !== reviewer.id &&
          canManageTask(reviewer, task, { assigneeId: reviewer.id })
      : false;
  }
  /** Pasarla a otra persona (o a nadie): quien la tiene o un admin. */
  function canReassign(task: Task): boolean {
    const reviewer = me();
    return reviewer
      ? canManageTask(reviewer, task, { assigneeId: OTHER_PERSON })
      : false;
  }

  async function report(outcome: Promise<{ ok: boolean; message?: string }>) {
    const result = await outcome;
    if (!result.ok && result.message) snackbar.error(result.message);
  }

  /** Guarda desde la hoja: si sale bien, avisa abajo; si no, devuelve el motivo para que la hoja lo muestre (y siga abierta). */
  async function save(
    outcome: Promise<{ ok: boolean; message?: string }>,
    success: string,
  ) {
    const result = await outcome;
    if (result.ok) snackbar.success(success);
    return result;
  }

  async function create(options: CreateOptions = {}) {
    const reviewer = me();
    if (!reviewer) return;
    if (review.labels.labels().length === 0) await review.labels.load();
    await overlay.sheet(TaskFormSheet, {
      onSave: (task: NewTask | TaskPatch) =>
        save(review.tasks.create(task as NewTask), 'Tarea creada'),
      documents: options.documentLocked ? [] : (review.documents() ?? []),
      people: isAdmin() ? review.tasks.people() : [],
      meId: reviewer.id,
      today: today(),
      documentId: options.documentId,
      documentLocked: options.documentLocked,
    });
  }

  async function edit(task: Task) {
    const reviewer = me();
    if (!reviewer) return;
    if (review.labels.labels().length === 0) await review.labels.load();
    if (canReassign(task) && review.tasks.people().length === 0) {
      await review.tasks.loadPeople();
    }
    await overlay.sheet(TaskFormSheet, {
      task,
      onSave: (patch: NewTask | TaskPatch) =>
        save(review.tasks.patch(task.id, patch as TaskPatch), 'Tarea guardada'),
      documents: [],
      people: canReassign(task) ? review.tasks.people() : [],
      canSetStatus: canToggle(task),
      meId: reviewer.id,
      today: today(),
    });
  }

  async function assignMe(task: Task) {
    const reviewer = me();
    if (reviewer) {
      await report(review.tasks.patch(task.id, { assigneeId: reviewer.id }));
    }
  }

  async function reassign(task: Task) {
    const reviewer = me();
    if (!reviewer) return;
    if (review.tasks.people().length === 0) await review.tasks.loadPeople();
    const result = await overlay.sheet(SelectSheet, {
      kicker: 'Tareas',
      title: 'Responsable',
      selection: 'single' as const,
      searchLabel: 'Buscar personas',
      items: personItems(review.tasks.people(), reviewer.id, task, avatarOf),
      selected: task.assigneeId ? [task.assigneeId] : [],
      noneLabel: 'Nadie',
    });
    const id = result ? (result[0] ?? null) : undefined;
    if (id !== undefined && id !== task.assigneeId) {
      await report(review.tasks.patch(task.id, { assigneeId: id }));
    }
  }

  /** La información de la persona a cargo de la tarea. */
  async function openAssignee(task: Task) {
    if (task.assigneeId === null) return;
    await overlay.sheet(AssigneeSheet, { person: assigneeOf(task) });
  }

  /** La tarjeta de una persona (nombre y municipio). */
  async function openPerson(person: PersonInfo) {
    await overlay.sheet(AssigneeSheet, { person });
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
    openPerson: (person: PersonInfo) => void openPerson(person),
    assignMe: (task: Task) => void assignMe(task),
    reassign: (task: Task) => void reassign(task),
    canAssignMe,
    canReassign,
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
