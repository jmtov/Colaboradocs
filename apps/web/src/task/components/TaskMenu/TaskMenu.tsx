import type { TaskStatus } from '@colaboradocs/review-core';
import {
  Button,
  MenuConfirm,
  MenuItem,
  MenuPanel,
} from '@colaboradocs/review-ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PlayIcon from 'lucide-solid/icons/play';
import TrashIcon from 'lucide-solid/icons/trash';
import UndoIcon from 'lucide-solid/icons/undo-2';
import { Show } from 'solid-js';
import { useTaskMenu } from './TaskMenu.hooks';

type Props = {
  /** Nombre de la tarea, para la etiqueta del botón. */
  title: string;
  /** Sin esto no hay «Editar». */
  onEdit?: () => void;
  /** Sin esto no hay «Eliminar». */
  onDelete?: () => void;
  /** El estado de la tarea, para ofrecer el paso siguiente (por hacer ⇄ en curso). */
  status?: TaskStatus;
  /** Sin esto no hay cambio de estado en el menú (la marca de hecha va aparte, en la fila). */
  onSetStatus?: (status: TaskStatus) => void;
};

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
        <Show
          when={menu.confirming()}
          fallback={
            <>
              <Show when={props.onSetStatus && props.status === 'todo'}>
                <MenuItem
                  icon={PlayIcon}
                  label="Pasar a en curso"
                  onClick={() => menu.setStatus('doing')}
                />
              </Show>
              <Show when={props.onSetStatus && props.status === 'doing'}>
                <MenuItem
                  icon={UndoIcon}
                  label="Volver a por hacer"
                  onClick={() => menu.setStatus('todo')}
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
      </MenuPanel>
    </>
  );
}
