import type { Label } from '@colaboradocs/review-core';
import { Menu, type MenuItem } from '@enrique/ui';
import ArchiveIcon from 'lucide-solid/icons/archive';
import CloudOffIcon from 'lucide-solid/icons/cloud-off';
import DownloadIcon from 'lucide-solid/icons/download';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import TagIcon from 'lucide-solid/icons/tag';
import UploadIcon from 'lucide-solid/icons/upload';
import { useDocumentMenu } from './DocumentMenu.hooks';

type Props = {
  id: string;
  title: string;
  /** Las etiquetas que lleva ahora. */
  labels: Label[];
  /** Editar, etiquetar, reemplazar y archivar son de admins; fijar, de todas las personas. */
  isAdmin: boolean;
};

/** Menú de un documento: fijarlo y tenerlo sin conexión (todas las personas) y, para admins, editarlo, etiquetarlo, reemplazar el archivo o archivarlo. */
export default function DocumentMenu(props: Props) {
  const documentMenu = useDocumentMenu(
    () => props.id,
    () => props.title,
    () => props.labels,
  );

  const needsServer = (description?: string) =>
    documentMenu.online() ? description : 'Requiere conexión';

  const adminItems = (): MenuItem[] => [
    {
      icon: PencilIcon,
      label: 'Editar',
      description: needsServer('Abre el editor con el borrador'),
      disabled: !documentMenu.online(),
      onSelect: documentMenu.edit,
    },
    {
      icon: TagIcon,
      label: 'Etiquetas',
      description: needsServer('Elige de la lista del espacio'),
      disabled: !documentMenu.online(),
      onSelect: documentMenu.editLabels,
    },
    {
      icon: UploadIcon,
      label: 'Reemplazar documento',
      description: needsServer('Sube otro archivo con el mismo id'),
      disabled: !documentMenu.online(),
      onSelect: documentMenu.replace,
    },
    {
      icon: ArchiveIcon,
      label: 'Archivar',
      description: needsServer(),
      disabled: !documentMenu.online(),
      tone: 'danger',
      onSelect: documentMenu.askArchive,
    },
  ];

  const items = (): MenuItem[] => [
    {
      icon: documentMenu.pin.pinned() ? PinOffIcon : PinIcon,
      label: documentMenu.pin.label(),
      onSelect: documentMenu.pin.toggle,
    },
    {
      icon: documentMenu.offlineCopy.downloaded() ? CloudOffIcon : DownloadIcon,
      label: documentMenu.offlineCopy.label(),
      description: documentMenu.offlineCopy.downloaded()
        ? 'Borra la copia de este dispositivo'
        : 'Guarda el texto, los comentarios y las imágenes',
      onSelect: documentMenu.toggleOfflineCopy,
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
