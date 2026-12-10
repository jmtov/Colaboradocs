import {
  isIsoDate,
  MAX_TASK_TITLE_LENGTH,
  type RichDoc,
  TASK_STATUSES,
  type Task,
  type TaskPatch,
  type TaskStatus,
} from '@colaboradocs/review-core';
import { BottomSheet, Button, useOverlay } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, For, Show } from 'solid-js';
import ChoiceSheet from '@/shared/ui/ChoiceSheet/ChoiceSheet';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import PickRow from '@/shared/ui/FieldGroup/PickRow';
import LabelsSheet from '@/shared/ui/LabelsSheet/LabelsSheet';
import RichTextEditor from '@/shared/ui/RichText/RichTextEditor';
import { TASK_STATUS_LABELS } from '@/task/task.constants';
import styles from './NewTaskSheet.module.css';
import type { NewTaskSheetProps } from './NewTaskSheet.types';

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

/** Una tarea nueva: qué, para cuándo, de qué documento, con qué etiquetas y, si eres admin, para quién. Al editar, también el estado. */
export default function NewTaskSheet(props: NewTaskSheetProps) {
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
  const overlay = useOverlay();
  const [labelIds, setLabelIds] = createSignal(labelIdsOf(props.task));
  const [status, setStatus] = createSignal<TaskStatus>(
    props.task?.status ?? 'todo',
  );
  const valid = () => title().trim() !== '' && isIsoDate(dueDate());

  /** Los nombres de las etiquetas elegidas, para mostrarlas en la fila; solo cuentan las que siguen en el catálogo. */
  const chosenNames = () =>
    props.labels
      .filter((label) => labelIds().includes(label.id))
      .map((label) => label.name);

  /** Cómo se llama quien la tiene, para la fila. */
  const assigneeName = () => {
    const id = assigneeId();
    if (id === null) return 'Nadie';
    if (id === props.meId) return 'Yo';
    return (
      props.people.find((person) => person.id === id)?.name ??
      props.task?.assigneeName ??
      'Otra persona'
    );
  };
  const documentTitle = () =>
    props.documents.find((item) => item.id === documentId())?.title ??
    'Ninguno';

  async function chooseAssignee() {
    const result = await overlay.sheet(ChoiceSheet, {
      kicker: 'Tareas',
      title: 'Responsable',
      placeholder: 'Buscar personas',
      options: props.people.map((person) => ({
        id: person.id,
        label: person.id === props.meId ? 'Yo' : person.name,
        hint: person.municipality ?? undefined,
      })),
      current: assigneeId(),
      noneLabel: 'Nadie',
    });
    if (result) setAssigneeId(result.id);
  }

  async function chooseDocument() {
    const result = await overlay.sheet(ChoiceSheet, {
      kicker: 'Tareas',
      title: 'Documento',
      placeholder: 'Buscar documentos',
      options: props.documents.map((item) => ({
        id: item.id,
        label: item.title,
      })),
      current: documentId() || null,
      noneLabel: 'Ninguno',
    });
    if (result) setDocumentId(result.id ?? '');
  }

  /** Abre el cajón para elegir etiquetas (con buscador y grupos); cerrarlo sin guardar no cambia nada. */
  async function chooseLabels() {
    const ids = await overlay.sheet(LabelsSheet, {
      kicker: 'Tareas',
      labels: props.labels,
      groups: props.groups,
      current: labelIds(),
    });
    if (ids) setLabelIds(ids);
  }

  /** Solo lo que cambió respecto de la tarea que se edita. */
  function changes(task: Task): TaskPatch {
    return {
      ...(title().trim() !== task.title ? { title: title().trim() } : {}),
      ...(sameDescription(description(), task.description)
        ? {}
        : { description: description() }),
      ...(dueDate() !== task.dueDate ? { dueDate: dueDate() } : {}),
      ...(assigneeId() !== task.assigneeId ? { assigneeId: assigneeId() } : {}),
      ...(!sameIds(labelIds(), labelIdsOf(task))
        ? { labelIds: labelIds() }
        : {}),
      ...(props.canSetStatus && status() !== task.status
        ? { status: status() }
        : {}),
    };
  }

  function save() {
    if (!valid()) return;
    if (props.task) {
      const patch = changes(props.task);
      if (Object.keys(patch).length === 0) props.close();
      else props.close(patch);
      return;
    }
    props.close({
      title: title().trim(),
      dueDate: dueDate(),
      documentId: documentId() || null,
      ...(description() ? { description: description() } : {}),
      ...(labelIds().length > 0 ? { labelIds: labelIds() } : {}),
      ...(assigneeId() !== props.meId ? { assigneeId: assigneeId() } : {}),
    });
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="Tareas"
      title={editing() ? 'Editar la tarea' : 'Nueva tarea'}
      compact
      tall
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup title="Tarea">
          <FieldRow label="Título">
            <input
              class={fieldStyles.input}
              value={title()}
              maxLength={MAX_TASK_TITLE_LENGTH}
              placeholder="Escribir a la persona"
              onInput={(event) => setTitle(event.currentTarget.value)}
            />
          </FieldRow>
          <FieldRow label="Fecha límite">
            <input
              class={fieldStyles.input}
              type="date"
              min={editing() ? undefined : props.today}
              value={dueDate()}
              onInput={(event) => setDueDate(event.currentTarget.value)}
            />
          </FieldRow>
          <Show when={props.people.length > 0}>
            <PickRow
              label="Responsable"
              value={assigneeName()}
              empty={assigneeId() === null}
              onPick={() => void chooseAssignee()}
            />
          </Show>
          <Show when={editing() && props.canSetStatus}>
            <FieldRow label="Estado">
              <select
                class={fieldStyles.input}
                value={status()}
                onChange={(event) =>
                  setStatus(event.currentTarget.value as TaskStatus)
                }
              >
                <For each={TASK_STATUSES}>
                  {(item) => (
                    <option value={item}>{TASK_STATUS_LABELS[item]}</option>
                  )}
                </For>
              </select>
            </FieldRow>
          </Show>
          <Show when={props.labels.length > 0}>
            <PickRow
              label="Etiquetas"
              value={
                chosenNames().length > 0 ? chosenNames().join(', ') : 'Ninguna'
              }
              empty={chosenNames().length === 0}
              onPick={() => void chooseLabels()}
            />
          </Show>
          <Show when={!props.documentLocked && !editing()}>
            <PickRow
              label="Documento"
              value={documentTitle()}
              empty={!documentId()}
              onPick={() => void chooseDocument()}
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
        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button
            icon={CheckIcon}
            variant="primary"
            disabled={!valid()}
            onClick={save}
          >
            {editing() ? 'Guardar' : 'Crear tarea'}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
