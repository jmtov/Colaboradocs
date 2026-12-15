import type { TaskStatus } from '@colaboradocs/review-core';
import {
  Button,
  type MenuContent,
  type MenuItem,
  useOverlay,
} from '@enrique/ui';
import ArrowDownIcon from 'lucide-solid/icons/arrow-down';
import ArrowDownToLineIcon from 'lucide-solid/icons/arrow-down-to-line';
import ArrowUpIcon from 'lucide-solid/icons/arrow-up';
import ArrowUpDownIcon from 'lucide-solid/icons/arrow-up-down';
import ArrowUpToLineIcon from 'lucide-solid/icons/arrow-up-to-line';
import BanIcon from 'lucide-solid/icons/ban';
import ChevronLeftIcon from 'lucide-solid/icons/chevron-left';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import TrashIcon from 'lucide-solid/icons/trash';
import UserPlusIcon from 'lucide-solid/icons/user-plus';
import UsersIcon from 'lucide-solid/icons/users';
import {
  TASK_STATUS_ICONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
} from '@/task/task.constants';
import type { PriorityMove } from '@/task/task.order.utils';
import styles from './TaskMenu.module.css';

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
  /** Sin esto no hay «Marcar bloqueada» (o «Cambiar el bloqueo», si ya lo está). */
  onBlock?: () => void;
  /** Si la tarea está bloqueada: cambia el texto de la acción. */
  blocked?: boolean;
  /** El estado de la tarea, para ofrecer el paso siguiente (por hacer ⇄ en curso). */
  status?: TaskStatus;
  /** Sin esto no hay cambio de estado en el menú (la marca de hecha va aparte, en la fila). */
  onSetStatus?: (status: TaskStatus) => void;
  /** Con esto el menú tiene la sección «Prioridad»; `up` y `down` dicen si queda lugar para subir o bajar. */
  priority?: {
    up: boolean;
    down: boolean;
    onMove: (move: PriorityMove) => void;
  };
};

const STATUS_ORDER: TaskStatus[] = ['todo', 'doing', 'done'];

/** Menú de una tarea: cambiar su estado o su lugar, asignarla, editarla o eliminarla (con confirmación). */
export default function TaskMenu(props: Props) {
  const overlay = useOverlay();
  let anchor: HTMLElement | undefined;

  /** Cambia el menú por otro en el mismo botón: se abre cuando el que se tocó ya se cerró. */
  function show(content: () => MenuContent) {
    queueMicrotask(() => {
      if (anchor) overlay.menu(anchor, content);
    });
  }

  const statusIcon = (status: TaskStatus) => () => {
    const Icon = TASK_STATUS_ICONS[status];
    return <Icon class={styles[TASK_STATUS_TONES[status]]} />;
  };

  const back = (label: string): MenuItem => ({
    icon: ChevronLeftIcon,
    label,
    onSelect: () => show(main),
  });

  const statuses = (): MenuContent => ({
    groups: [
      { items: [back('Cambiar estado')] },
      {
        items: STATUS_ORDER.map((status) => ({
          icon: statusIcon(status),
          label: TASK_STATUS_LABELS[status],
          checked: props.status === status,
          onSelect: () => props.onSetStatus?.(status),
        })),
      },
    ],
  });

  const priorities = (): MenuContent => {
    const move = (
      icon: MenuItem['icon'],
      label: string,
      to: PriorityMove,
      allowed: boolean,
    ): MenuItem => ({
      icon,
      label,
      disabled: !allowed,
      onSelect: () => props.priority?.onMove(to),
    });
    const up = !!props.priority?.up;
    const down = !!props.priority?.down;
    return {
      groups: [
        { items: [back('Prioridad')] },
        {
          items: [
            move(ArrowUpToLineIcon, 'Llevar al principio', 'top', up),
            move(ArrowUpIcon, 'Subir de prioridad', 'up', up),
            move(ArrowDownIcon, 'Bajar de prioridad', 'down', down),
            move(ArrowDownToLineIcon, 'Llevar al final', 'bottom', down),
          ],
        },
      ],
    };
  };

  function askRemove() {
    void overlay.confirm({
      title: '¿Eliminar la tarea?',
      message: 'La tarea se elimina para todas las personas.',
      action: () => props.onDelete?.(),
    });
  }

  const main = (): MenuContent => {
    const items: MenuItem[] = [];
    const status = props.status;
    if (props.onSetStatus && status) {
      items.push({
        icon: statusIcon(status),
        label: 'Cambiar estado',
        description: `Ahora: ${TASK_STATUS_LABELS[status]}`,
        onSelect: () => show(statuses),
      });
    }
    if (props.priority) {
      items.push({
        icon: ArrowUpDownIcon,
        label: 'Prioridad',
        description: 'Su lugar en la lista',
        onSelect: () => show(priorities),
      });
    }
    if (props.onAssignMe) {
      items.push({
        icon: UserPlusIcon,
        label: 'Asignármela',
        onSelect: () => props.onAssignMe?.(),
      });
    }
    if (props.onReassign) {
      items.push({
        icon: UsersIcon,
        label: 'Reasignar',
        description: 'Pasarla a otra persona',
        onSelect: () => props.onReassign?.(),
      });
    }
    if (props.onBlock) {
      items.push({
        icon: BanIcon,
        label: props.blocked ? 'Cambiar el bloqueo' : 'Marcar bloqueada',
        description: 'Lo que la frena, para que el equipo lo vea',
        onSelect: () => props.onBlock?.(),
      });
    }
    if (props.onEdit) {
      items.push({
        icon: PencilIcon,
        label: 'Editar',
        description: 'Cambia el título, la fecha, la etiqueta o la persona',
        onSelect: () => props.onEdit?.(),
      });
    }
    if (props.onDelete) {
      items.push({
        icon: TrashIcon,
        label: 'Eliminar',
        tone: 'danger',
        onSelect: askRemove,
      });
    }
    return { groups: [{ items }] };
  };

  return (
    <Button
      icon={EllipsisVerticalIcon}
      size="sm"
      aria-label={`Acciones de la tarea «${props.title}»`}
      aria-haspopup="menu"
      onClick={(event) => {
        anchor = event.currentTarget as HTMLElement;
        overlay.menu(anchor, main);
      }}
    />
  );
}
