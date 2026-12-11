import {
  MAX_TASK_TITLE_LENGTH,
  type NewTask,
  type RichDoc,
  type Task,
  type TaskPatch,
  type TaskStatus,
} from '@colaboradocs/review-core';
import { createSignal, Show } from 'solid-js';
import LabelsField from '@/label/components/LabelsField/LabelsField';
import { usePersonAvatar } from '@/person/person.hooks';
import { personItems } from '@/person/person.utils';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import RichTextEditor from '@/shared/ui/RichText/RichTextEditor';
import { statusItems } from '@/task/task.utils';
import type { TaskFormProps } from './TaskForm.types';
import {
  documentItems,
  type TaskField,
  taskFormErrors,
} from './TaskForm.utils';

/** Los ids de las etiquetas de la tarea que se edita; vacío si no hay tarea o no tiene. */
function labelIdsOf(task: Task | undefined): string[] {
  return task ? task.labels.map((label) => label.id) : [];
}

/** Las dos listas llevan las mismas etiquetas, sin importar el orden. */
function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Dos descripciones iguales (o las dos vacías). */
function sameDescription(a: RichDoc | null, b: RichDoc | null): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Crear o editar una tarea: qué, para cuándo, de qué documento, con qué etiquetas y, si eres admin, para quién. Al editar, también el estado. No sabe dónde se muestra. */
export default function TaskForm(props: TaskFormProps) {
  const avatarOf = usePersonAvatar();
  const editing = () => props.task !== undefined;
  const [title, setTitle] = createSignal(props.task?.title ?? '');
  const [dueDate, setDueDate] = createSignal(props.task?.dueDate ?? '');
  const [documentId, setDocumentId] = createSignal(props.documentId ?? '');
  // `null` es «Nadie». Al crear parte de quien la crea; al editar, de lo que tiene.
  const [assigneeId, setAssigneeId] = createSignal<string | null>(
    props.task ? props.task.assigneeId : props.meId,
  );
  const [description, setDescription] = createSignal<RichDoc | null>(
    props.task?.description ?? null,
  );
  const [labelIds, setLabelIds] = createSignal(
    props.task ? labelIdsOf(props.task) : (props.labelIds ?? []),
  );
  const [status, setStatus] = createSignal<TaskStatus>(
    props.task?.status ?? 'todo',
  );

  /** Solo lo que cambió respecto de la tarea que se edita. */
  function changes(task: Task): TaskPatch {
    return {
      ...(title().trim() !== task.title ? { title: title().trim() } : {}),
      ...(sameDescription(description(), task.description)
        ? {}
        : { description: description() }),
      ...(dueDate() !== (task.dueDate ?? '')
        ? { dueDate: dueDate() || null }
        : {}),
      ...(assigneeId() !== task.assigneeId ? { assigneeId: assigneeId() } : {}),
      ...(!sameIds(labelIds(), labelIdsOf(task))
        ? { labelIds: labelIds() }
        : {}),
      ...(props.canSetStatus && status() !== task.status
        ? { status: status() }
        : {}),
    };
  }

  /** Lo que se guarda: la tarea nueva o, al editar, solo lo que cambió. */
  function value(): NewTask | TaskPatch {
    if (props.task) return changes(props.task);
    return {
      title: title().trim(),
      ...(dueDate() ? { dueDate: dueDate() } : {}),
      documentId: documentId() || null,
      ...(description() ? { description: description() } : {}),
      ...(labelIds().length > 0 ? { labelIds: labelIds() } : {}),
      ...(assigneeId() !== props.meId ? { assigneeId: assigneeId() } : {}),
    };
  }

  const form = useForm<{ title: string; dueDate: string }, TaskField>({
    fields: ['title', 'dueDate'],
    validate: taskFormErrors,
    save: () => props.onSubmit(value()),
    fallbackMessage: 'No se pudo guardar la tarea.',
  });

  async function submit() {
    // Sin cambios no hay nada que guardar (pero un formulario inválido sí avisa).
    if (
      props.task &&
      Object.keys(changes(props.task)).length === 0 &&
      Object.keys(taskFormErrors({ title: title(), dueDate: dueDate() }))
        .length === 0
    ) {
      props.onCancel();
      return;
    }
    if (await form.submit({ title: title(), dueDate: dueDate() })) {
      props.onSaved();
    }
  }

  return (
    <>
      <FieldGroup title="Tarea">
        <FieldRow label="Título" error={form.errors().title}>
          <input
            ref={form.ref('title')}
            class={fieldStyles.input}
            value={title()}
            maxLength={MAX_TASK_TITLE_LENGTH}
            placeholder="Escribir a la persona"
            aria-invalid={form.errors().title ? 'true' : undefined}
            onInput={(event) => {
              setTitle(event.currentTarget.value);
              form.clear('title');
            }}
          />
        </FieldRow>
        <FieldRow label="Fecha límite (opcional)" error={form.errors().dueDate}>
          <input
            ref={form.ref('dueDate')}
            class={fieldStyles.input}
            type="date"
            min={editing() ? undefined : props.today}
            value={dueDate()}
            aria-invalid={form.errors().dueDate ? 'true' : undefined}
            onInput={(event) => {
              setDueDate(event.currentTarget.value);
              form.clear('dueDate');
            }}
          />
        </FieldRow>
        <Show when={props.people.length > 0}>
          <ItemSelectField
            label="Responsable"
            kicker="Tareas"
            placeholder="Nadie"
            selection="single"
            items={personItems(props.people, props.meId, props.task, avatarOf)}
            value={assigneeId() === null ? [] : [assigneeId() as string]}
            onChange={(ids) => setAssigneeId(ids[0] ?? null)}
            sheet={{ noneLabel: 'Nadie', searchLabel: 'Buscar personas' }}
          />
        </Show>
        <Show when={editing() && props.canSetStatus}>
          <ItemSelectField
            label="Estado"
            kicker="Tareas"
            placeholder="Por hacer"
            selection="single"
            items={statusItems()}
            value={[status()]}
            onChange={(ids) => setStatus((ids[0] as TaskStatus) ?? status())}
          />
        </Show>
        <LabelsField
          kicker="Tareas"
          value={labelIds()}
          onChange={setLabelIds}
        />
        <Show when={!props.documentLocked && !editing()}>
          <ItemSelectField
            label="Documento"
            kicker="Tareas"
            placeholder="Ninguno"
            selection="single"
            items={documentItems(props.documents)}
            value={documentId() ? [documentId()] : []}
            onChange={(ids) => setDocumentId(ids[0] ?? '')}
            sheet={{ noneLabel: 'Ninguno', searchLabel: 'Buscar documentos' }}
          />
        </Show>
      </FieldGroup>
      <FieldGroup title="Descripción">
        <RichTextEditor
          label="Descripción de la tarea"
          value={description()}
          onChange={setDescription}
        />
      </FieldGroup>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={editing() ? 'Guardar' : 'Crear tarea'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
