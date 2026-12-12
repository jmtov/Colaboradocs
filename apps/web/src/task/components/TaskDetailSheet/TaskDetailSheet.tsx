import {
  type CatalogLabel,
  groupLabels,
  type LabelGroup,
  type Task,
} from '@colaboradocs/review-core';
import {
  type SheetLayerProps,
  useOverlay,
  useReview,
} from '@colaboradocs/review-ui';
import { Button, Sheet } from '@enrique/ui';
import PencilIcon from 'lucide-solid/icons/pencil';
import { For, Show } from 'solid-js';
import { useOfflineCopy } from '@/shared/offline/offlineCopy.hooks';
import { documentPath, labelPath, navigate } from '@/shared/router/router';
import Avatar from '@/shared/ui/Avatar/Avatar';
import RichTextView from '@/shared/ui/RichText/RichTextView';
import SectionTitle from '@/shared/ui/SectionTitle/SectionTitle';
import TextButton from '@/shared/ui/TextButton/TextButton';
import { TASK_STATUS_LABELS } from '@/task/task.constants';
import PersonSheet, { assigneeOf } from '../PersonSheet/PersonSheet';
import TaskComments from '../TaskComments/TaskComments';
import { formatDueDate } from '../TaskRow/task.utils';
import styles from './TaskDetailSheet.module.css';

type Props = SheetLayerProps<'edit'> & {
  task: Task;
  /** El catálogo de etiquetas y sus grupos: de ahí sale a qué grupo pertenece cada etiqueta de la tarea. */
  catalog: CatalogLabel[];
  groups: LabelGroup[];
  /** Sin esto no hay botón «Editar». */
  canEdit: boolean;
};

/** El detalle de una tarea: su descripción completa y los datos de la fila. «Editar» abre el formulario. */
export default function TaskDetailSheet(props: Props) {
  const overlay = useOverlay();
  const review = useReview();
  const offlineCopy = useOfflineCopy(
    'task',
    () => props.task.id,
    () => ({ title: props.task.title, task: props.task }),
  );
  /** Las etiquetas de la tarea, cada una bajo su grupo; las que no tienen, en «Etiquetas». */
  const labelRows = () =>
    groupLabels(
      props.task.labels.map(
        (label) =>
          props.catalog.find((item) => item.id === label.id) ?? {
            ...label,
            groupId: null,
            description: null,
            icon: null,
            color: null,
          },
      ),
      props.groups,
    );

  /** Abre la información de la persona (la hoja del detalle queda debajo). */
  async function openAssignee() {
    await overlay.sheet(PersonSheet, { person: assigneeOf(props.task) });
  }

  /** Cierra la hoja y lleva a la página de la etiqueta. */
  function openLabel(id: string) {
    props.close();
    navigate(labelPath(id));
  }

  /** Cierra la hoja y lleva al documento de la tarea. */
  function openDocument() {
    props.close();
    if (props.task.documentId) navigate(documentPath(props.task.documentId));
  }

  return (
    <Sheet
      open={props.open}
      subtitle="Tarea"
      title={props.task.title}
      onClose={props.onClose}
      headerRight={
        <Show when={props.canEdit}>
          <Button icon={PencilIcon} onClick={() => props.close('edit')}>
            Editar
          </Button>
        </Show>
      }
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <dl class={styles.facts}>
          <dt>Fecha límite</dt>
          <dd>{formatDueDate(props.task.dueDate)}</dd>
          <dt>Estado</dt>
          <dd>{TASK_STATUS_LABELS[props.task.status]}</dd>
          <Show when={props.task.blockedReason && props.task.status !== 'done'}>
            <dt>Bloqueada</dt>
            <dd>{props.task.blockedReason}</dd>
          </Show>
          <dt>Responsable</dt>
          <dd>
            <Show when={props.task.assigneeId} fallback="Sin asignar">
              <span class={styles.person}>
                <Avatar
                  name={props.task.assigneeName ?? ''}
                  src={review.peopleAvatars.urlFor(
                    props.task.assigneeId,
                    props.task.assigneeAvatarAt,
                  )}
                  size="xs"
                />
                <TextButton resting onClick={openAssignee}>
                  {props.task.assigneeName}
                </TextButton>
              </span>
            </Show>
          </dd>
          <Show when={props.task.documentTitle}>
            <dt>Documento</dt>
            <dd>
              <TextButton resting onClick={openDocument}>
                {props.task.documentTitle}
              </TextButton>
            </dd>
          </Show>
          <dt>Sin conexión</dt>
          <dd>
            <TextButton resting onClick={() => void offlineCopy.toggle()}>
              {offlineCopy.label()}
            </TextButton>
          </dd>
          <For each={labelRows()}>
            {(row) => (
              <>
                <dt>{row.group?.name ?? 'Etiquetas'}</dt>
                <dd>
                  <For each={row.labels}>
                    {(label, index) => (
                      <>
                        <Show when={index() > 0}>{', '}</Show>
                        <TextButton resting onClick={() => openLabel(label.id)}>
                          {label.name}
                        </TextButton>
                      </>
                    )}
                  </For>
                </dd>
              </>
            )}
          </For>
        </dl>
        <div class={styles.divider} />
        <section class={styles.description}>
          <SectionTitle as="h3">Descripción</SectionTitle>
          <Show
            when={props.task.description}
            fallback={<p class={styles.empty}>Sin descripción.</p>}
          >
            {(doc) => <RichTextView doc={doc()} />}
          </Show>
        </section>
        <div class={styles.divider} />
        <TaskComments taskId={props.task.id} />
      </div>
    </Sheet>
  );
}
