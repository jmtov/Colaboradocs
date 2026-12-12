import type { Label } from '@colaboradocs/review-core';
import { Menu, type MenuItem } from '@enrique/ui';
import ArchiveIcon from 'lucide-solid/icons/archive';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import TagIcon from 'lucide-solid/icons/tag';
import { useDeckMenu } from './DeckMenu.hooks';

type Props = {
  id: string;
  title: string;
  /** Las etiquetas que lleva ahora. */
  labels: Label[];
  /** Se llama tras archivar, para que la home vuelva a pedir la lista. */
  onChange: () => void;
  /** Editar, etiquetar y archivar son de admins; fijar, de todas las personas. */
  isAdmin: boolean;
};

/** Menú de una presentación: fijarla (todas las personas) y, para admins, editar, etiquetar o archivar. */
export default function DeckMenu(props: Props) {
  const menu = useDeckMenu(
    () => props.id,
    () => props.title,
    () => props.labels,
    () => props.onChange(),
  );

  const needsServer = (description?: string) =>
    menu.online() ? description : 'Requiere conexión';

  const adminItems = (): MenuItem[] => [
    {
      icon: PencilIcon,
      label: 'Editar',
      description: needsServer('Abre el editor de la presentación'),
      disabled: !menu.online(),
      onSelect: menu.edit,
    },
    {
      icon: TagIcon,
      label: 'Etiquetas',
      description: needsServer('Elige de la lista del espacio'),
      disabled: !menu.online(),
      onSelect: menu.editLabels,
    },
    {
      icon: ArchiveIcon,
      label: 'Archivar',
      description: needsServer(),
      disabled: !menu.online(),
      tone: 'danger',
      onSelect: menu.askArchive,
    },
  ];

  const items = (): MenuItem[] => [
    {
      icon: menu.pin.pinned() ? PinOffIcon : PinIcon,
      label: menu.pin.label(),
      onSelect: menu.pin.toggle,
    },
    ...(props.isAdmin ? adminItems() : []),
  ];

  return (
    <Menu
      label={`Acciones de «${props.title}»`}
      trigger={{ icon: EllipsisVerticalIcon, size: 'md' }}
      items={items()}
    />
  );
}
