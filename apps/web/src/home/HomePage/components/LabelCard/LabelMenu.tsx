import { Menu, type MenuItem } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import TrashIcon from 'lucide-solid/icons/trash';
import { usePin } from '../../pin.hooks';

type Props = {
  id: string;
  name: string;
  /** Editar y eliminar son de admins; fijar, de todas las personas. */
  onEdit?: () => void;
  onRemove?: () => void;
};

/** El menú de la tarjeta de una etiqueta: fijarla (o quitarla de fijados) y, para admins, editarla o eliminarla. */
export default function LabelMenu(props: Props) {
  const pin = usePin('label', () => props.id);

  const items = (): MenuItem[] => [
    {
      label: pin.label(),
      icon: pin.pinned() ? PinOffIcon : PinIcon,
      onSelect: pin.toggle,
    },
    ...(props.onEdit
      ? [{ label: 'Editar', icon: PencilIcon, onSelect: props.onEdit }]
      : []),
    ...(props.onRemove
      ? [
          {
            label: 'Eliminar',
            icon: TrashIcon,
            tone: 'danger' as const,
            onSelect: props.onRemove,
          },
        ]
      : []),
  ];

  return (
    <Menu
      label={`Acciones de «${props.name}»`}
      trigger={{ icon: EllipsisVerticalIcon, size: 'md' }}
      items={items()}
    />
  );
}
