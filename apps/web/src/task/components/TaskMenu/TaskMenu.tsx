import type { TaskStatus } from '@colaboradocs/review-core';
import {
  Button,
  MenuConfirm,
  MenuItem,
  MenuPanel,
} from '@colaboradocs/review-ui';
import ChevronLeftIcon from 'lucide-solid/icons/chevron-left';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import TrashIcon from 'lucide-solid/icons/trash';
import UserPlusIcon from 'lucide-solid/icons/user-plus';
import UsersIcon from 'lucide-solid/icons/users';
import { For, Show } from 'solid-js';
import {
  TASK_STATUS_ICONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
} from '@/task/task.constants';
import { useTaskMenu } from './TaskMenu.hooks';

type Props = {
  /** Nombre de la tarea, para la etiqueta del botón. */
  title: string;
  /** Sin esto no hay «Editar». */
  onEdit?: () => void;
  /** Sin esto no hay «Eliminar». */
  onDelete?: () => void;
  /** Sin esto no hay «Asignármela». */
  onAssignMe?: () => void;
  /** Sin esto no hay «Reasignar». */
  onReassign?: () => void;
  /** El estado de la tarea, para ofrecer el paso siguiente (por hacer ⇄ en curso). */
  status?: TaskStatus;
  /** Sin esto no hay cambio de estado en el menú (la marca de hecha va aparte, en la fila). */
  onSetStatus?: (status: TaskStatus) => void;
};

const STATUS_ORDER: TaskStatus[] = ['todo', 'doing', 'done'];

/** Menú de una tarea: pasarla a en curso, editarla o eliminarla (con confirmación). */
export default function TaskMenu(props: Props) {
  const menu = useTaskMenu(() => props);

  return (
    <>
      <Button
        icon={EllipsisVerticalIcon}
        size="sm"
        ref={menu.refs.trigger}
        aria-label={`Acciones de la tarea «${props.title}»`}
        aria-haspopup="true"
        aria-expanded={menu.open()}
        onClick={menu.toggle}
      />
      <MenuPanel
        ref={(element) => {
          menu.refs.menu = element;
        }}
        onToggle={menu.onToggle}
      >
        <Show when={menu.choosingStatus()}>
          <MenuItem
            icon={ChevronLeftIcon}
            label="Cambiar estado"
            onClick={menu.closeStatus}
          />
          <For each={STATUS_ORDER}>
            {(status) => (
              <MenuItem
                icon={TASK_STATUS_ICONS[status]}
                iconTone={TASK_STATUS_TONES[status]}
                label={TASK_STATUS_LABELS[status]}
                checked={props.status === status}
                onClick={() => menu.setStatus(status)}
              />
            )}
          </For>
        </Show>
        <Show when={!menu.choosingStatus()}>
          <Show
            when={menu.confirming()}
            fallback={
              <>
                <Show when={props.onSetStatus && props.status}>
                  <MenuItem
                    icon={TASK_STATUS_ICONS[props.status as TaskStatus]}
                    iconTone={TASK_STATUS_TONES[props.status as TaskStatus]}
                    label="Cambiar estado"
                    description={`Ahora: ${TASK_STATUS_LABELS[props.status as TaskStatus]}`}
                    onClick={menu.openStatus}
                  />
                </Show>
                <Show when={props.onAssignMe}>
                  <MenuItem
                    icon={UserPlusIcon}
                    label="Asignármela"
                    onClick={menu.assignMe}
                  />
                </Show>
                <Show when={props.onReassign}>
                  <MenuItem
                    icon={UsersIcon}
                    label="Reasignar"
                    description="Pasarla a otra persona"
                    onClick={menu.reassign}
                  />
                </Show>
                <Show when={props.onEdit}>
                  <MenuItem
                    icon={PencilIcon}
                    label="Editar"
                    description="Cambia el título, la fecha, la etiqueta o la persona"
                    onClick={menu.edit}
                  />
                </Show>
                <Show when={props.onDelete}>
                  <MenuItem
                    icon={TrashIcon}
                    label="Eliminar"
                    danger
                    onClick={menu.askRemove}
                  />
                </Show>
              </>
            }
          >
            <MenuConfirm
              message="La tarea se elimina para todas las personas."
              confirmLabel="Eliminar"
              confirmIcon={TrashIcon}
              onConfirm={menu.remove}
              onCancel={menu.cancelRemove}
            />
          </Show>
        </Show>
      </MenuPanel>
    </>
  );
}
