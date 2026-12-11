import type {
  DocumentListItem,
  NewTask,
  Task,
  TaskPatch,
  TaskPerson,
} from '@colaboradocs/review-core';
import type { SaveOutcome } from '@/shared/form/form.types';

/**
 * Las propiedades del formulario de una tarea: crear una o, con `task`, editar una que ya existe. El formulario no
 * sabe dónde se muestra: guarda con `onSubmit` y avisa por `onSaved` o `onCancel`.
 */
export type TaskFormProps = {
  /** Guarda lo que armó el formulario (la tarea nueva o solo lo que cambió); dice si salió bien o por qué no. */
  onSubmit: (value: NewTask | TaskPatch) => Promise<SaveOutcome>;
  /** Ya se guardó (o no había nada que guardar). */
  onSaved: () => void;
  onCancel: () => void;
  /** La tarea que se edita; sin esto, se crea una nueva. */
  task?: Task;
  documents: DocumentListItem[];
  /** Solo admins asignan a otras personas; quien no, no ve el selector. */
  people: TaskPerson[];
  /** Al editar: quien mira puede cambiar el estado (la tiene asignada o es admin). */
  canSetStatus?: boolean;
  meId: string;
  /** El día de hoy (AAAA-MM-DD): la fecha no puede ser anterior. */
  today: string;
  /** Documento preseleccionado (el filtro de la lista), si lo hay. */
  documentId?: string;
  /** El documento ya está dado (se crea desde su editor): no se muestra el selector. */
  documentLocked?: boolean;
  /** Etiquetas con que arranca una tarea nueva (se crea desde la página de una etiqueta). */
  labelIds?: string[];
};
