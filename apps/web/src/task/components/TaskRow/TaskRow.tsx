import {
  dueState,
  type Task,
  type TaskStatus,
} from '@colaboradocs/review-core';
import BanIcon from 'lucide-solid/icons/ban';
import CheckIcon from 'lucide-solid/icons/check';
import { Show } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';
import TextButton from '@/shared/ui/TextButton/TextButton';
import TaskMenu from '@/task/components/TaskMenu/TaskMenu';
import { canSetStatusFrom } from '@/task/components/TaskMenu/TaskMenu.utils';
import { TASK_STATUS_ICONS, TASK_STATUS_LABELS } from '@/task/task.constants';
import type { PriorityMove } from '@/task/task.order.utils';
import styles from './TaskRow.module.css';
import { dueLabel, formatDueDate } from './task.utils';

type Props = {
  task: Task;
  /** El día de hoy (AAAA-MM-DD), para saber si venció. */
  today: string;
  /** Quién la tiene (nombre y, si hay, municipio): se muestra en las listas de varias personas. */
  assignee?: string;
  /** La imagen de perfil de quien la tiene (una dirección `blob:`); sin ella, sus iniciales. */
  assigneeAvatar?: string | null;
  /** Abre la información de quien la tiene; sin esto, su nombre es solo texto. */
  onOpenAssignee?: () => void;
  /** Abre el detalle (la descripción completa); sin esto, el título no es un botón. */
  onOpen?: () => void;
  /** Sin esto no hay «Editar» en el menú. */
  onEdit?: () => void;
  /** Sin esto no hay «Asignármela» en el menú. */
  onAssignMe?: () => void;
  /** Sin esto no hay «Reasignar» en el menú. */
  onReassign?: () => void;
  /** Sin esto no hay «Eliminar» en el menú. */
  onDelete?: () => void;
  /** Sin esto no hay «Marcar bloqueada» en el menú. */
  onBlock?: () => void;
  /** Si quien mira puede marcarla; por defecto sí. Sin permiso, el botón se ve pero no responde. */
  canToggle?: boolean;
  /** Sin el botón de marcar hecha: en las columnas por estado la columna ya lo dice y el estado se cambia desde el menú. */
  hideCheck?: boolean;
  onToggle: (done: boolean) => void;
  /** Sin esto, el menú no ofrece pasarla a en curso ni devolverla a por hacer. */
  onSetStatus?: (status: TaskStatus) => void;
  /** Sin esto el menú no tiene «Prioridad». */
  priority?: {
    up: boolean;
    down: boolean;
    onMove: (move: PriorityMove) => void;
  };
};

/** Una tarea en la lista: se marca hecha con el botón de la izquierda. */
export default function TaskRow(props: Props) {
  const state = () => dueState(props.task, props.today);
  const done = () => props.task.doneAt !== null;
  const label = () => dueLabel(state());
  // Una tarea hecha ya no está frenada: no se muestra el bloqueo.
  const blockedReason = () => (done() ? null : props.task.blockedReason);
  const hasMenu = () =>
    props.onEdit !== undefined ||
    props.onAssignMe !== undefined ||
    props.onReassign !== undefined ||
    props.onDelete !== undefined ||
    props.onBlock !== undefined ||
    props.priority !== undefined ||
    (props.onSetStatus !== undefined && canSetStatusFrom(props.task.status));

  return (
    <li
      class={styles.row}
      data-state={state()}
      data-tab={label() ? '' : undefined}
    >
      {/* «Vencida» u «Hoy» en una pestaña pegada a la esquina de abajo, dentro de la tarjeta: no gasta una línea. */}
      <Show when={label()}>
        <span class={styles.tab}>{label()}</span>
      </Show>
      <Show when={!props.hideCheck}>
        <button
          type="button"
          class={styles.check}
          aria-pressed={done()}
          disabled={props.canToggle === false}
          aria-label={done() ? 'Reabrir la tarea' : 'Marcar como hecha'}
          onClick={() => props.onToggle(!done())}
        >
          <Show when={done()}>
            <CheckIcon class={styles.mark} />
          </Show>
        </button>
      </Show>
      <div class={styles.body}>
        {/* Un bloque propio: un botón no se puede recortar a renglones. */}
        <div class={styles.title} classList={{ [styles.done]: done() }}>
          <Show when={props.onOpen} fallback={<span>{props.task.title}</span>}>
            {(open) => (
              <TextButton onClick={() => open()()}>
                {props.task.title}
              </TextButton>
            )}
          </Show>
        </div>
        <Show when={props.assignee}>
          {(name) => (
            <span class={styles.person}>
              <Avatar name={name()} src={props.assigneeAvatar} size="xs" />
              <Show
                when={props.onOpenAssignee}
                fallback={<span class={styles.assignee}>{name()}</span>}
              >
                {(openAssignee) => (
                  <TextButton
                    class={styles.assignee}
                    onClick={() => openAssignee()()}
                  >
                    {name()}
                  </TextButton>
                )}
              </Show>
            </span>
          )}
        </Show>
        <span class={styles.meta}>
          <span class={styles.date}>{formatDueDate(props.task.dueDate)}</span>
        </span>
        <Show when={blockedReason()}>
          {(reason) => (
            <span class={styles.blocked}>
              <BanIcon class={styles.blockedIcon} />
              <span>{reason()}</span>
            </span>
          )}
        </Show>
      </div>
      <Show when={hasMenu()}>
        <TaskMenu
          title={props.task.title}
          status={props.task.status}
          onEdit={props.onEdit}
          onAssignMe={props.onAssignMe}
          onReassign={props.onReassign}
          onBlock={props.onBlock}
          blocked={Boolean(blockedReason())}
          onDelete={props.onDelete}
          onSetStatus={props.onSetStatus}
          priority={props.priority}
        />
      </Show>
    </li>
  );
}
