import {
  type NewTask,
  type Task,
  type TaskPatch,
  type TaskStatus,
  todayIso,
} from '@colaboradocs/review-core';
import { useNotify, useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { usePersonAvatar } from '@/person/person.hooks';
import { personItems } from '@/person/person.utils';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import PersonSheet, {
  assigneeOf,
  type PersonInfo,
} from '@/task/components/PersonSheet/PersonSheet';
import TaskBlockedSheet from '@/task/components/TaskBlockedSheet/TaskBlockedSheet';
import TaskDetailSheet from '@/task/components/TaskDetailSheet/TaskDetailSheet';
import TaskFormSheet from '@/task/components/TaskFormSheet/TaskFormSheet';
import { useTaskPermissions } from '@/task/hooks/TaskPermissions.hooks';

type CreateOptions = {
  /** Documento preseleccionado. */
  documentId?: string;
  /** El documento ya está dado: no se muestra el selector. */
  documentLocked?: boolean;
  /** Etiquetas con que arranca la tarea nueva. */
  labelIds?: string[];
};

/** Crear, editar, marcar y borrar tareas desde cualquier pantalla: se guardan al instante. */
export function useTaskActions() {
  const review = useReview();
  const notify = useNotify();
  const overlay = useOverlay();
  const avatarOf = usePersonAvatar();

  const permissions = useTaskPermissions();
  const {
    me,
    canChange,
    canToggle,
    canRemove,
    canAssignMe,
    canReassign,
    canAssignOthers,
  } = permissions;
  const isAdmin = () => me()?.isAdmin === true;
  const today = () => todayIso(new Date());

  async function report(outcome: Promise<{ ok: boolean; message?: string }>) {
    const result = await outcome;
    if (!result.ok && result.message) notify.error(result.message);
  }

  /** Guarda desde la hoja: si sale bien, avisa abajo; si no, devuelve el motivo para que la hoja lo muestre (y siga abierta). */
  async function save(
    outcome: Promise<{ ok: boolean; message?: string }>,
    success: string,
  ) {
    const result = await outcome;
    if (result.ok) notify.success(success);
    return result;
  }

  async function create(options: CreateOptions = {}) {
    const reviewer = me();
    if (!reviewer) return;
    if (review.labels.labels().length === 0) await review.labels.load();
    // Quien puede asignar a otras personas (admin o quien cuida alguna etiqueta) las elige en el formulario.
    if (canAssignOthers() && review.tasks.people().length === 0) {
      await review.tasks.loadPeople();
    }
    await overlay.sheet(TaskFormSheet, {
      onSave: (task: NewTask | TaskPatch) =>
        save(review.tasks.create(task as NewTask), 'Tarea creada'),
      documents: options.documentLocked ? [] : (review.documents() ?? []),
      people: canAssignOthers() ? review.tasks.people() : [],
      meId: reviewer.id,
      today: today(),
      documentId: options.documentId,
      documentLocked: options.documentLocked,
      labelIds: options.labelIds,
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
      subtitle: 'Tareas',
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

  /** Marca la tarea bloqueada (con lo que la frena), cambia el motivo o quita el bloqueo. */
  async function block(task: Task) {
    const result = await overlay.sheet(TaskBlockedSheet, { task });
    if (result) await report(review.tasks.patch(task.id, result));
  }

  /** Guarda el orden de la lista de tareas de una etiqueta (las pendientes: las hechas van siempre al fondo). */
  async function reorder(labelId: string, ids: string[]) {
    await report(review.tasks.reorder(labelId, ids));
  }

  /** La información de la persona a cargo de la tarea. */
  async function openAssignee(task: Task) {
    if (task.assigneeId === null) return;
    await overlay.sheet(PersonSheet, { person: assigneeOf(task) });
  }

  /** La tarjeta de una persona (nombre y municipio). */
  async function openPerson(person: PersonInfo) {
    await overlay.sheet(PersonSheet, { person });
  }

  /** El detalle de la tarea; «Editar» desde ahí abre el formulario. */
  async function open(task: Task) {
    void review.notifications.markTaskRead(task.id);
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
    block: (task: Task) => void block(task),
    reorder: (labelId: string, ids: string[]) => void reorder(labelId, ids),
    reassign: (task: Task) => void reassign(task),
    canAssignMe,
    canReassign,
    /** ¿Cuida esta etiqueta (o es admin)? Gestiona su lista de tareas. */
    managesLabel: permissions.managesLabel,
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
