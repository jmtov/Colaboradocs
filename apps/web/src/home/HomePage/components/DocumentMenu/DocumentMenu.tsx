import type { Label } from '@colaboradocs/review-core';
import { MenuConfirm, MenuItem, MenuPanel } from '@colaboradocs/review-ui';
import { Button } from '@enrique/ui';
import ArchiveIcon from 'lucide-solid/icons/archive';
import CloudOffIcon from 'lucide-solid/icons/cloud-off';
import DownloadIcon from 'lucide-solid/icons/download';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import TagIcon from 'lucide-solid/icons/tag';
import UploadIcon from 'lucide-solid/icons/upload';
import { Show } from 'solid-js';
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

  return (
    <>
      <Button
        icon={EllipsisVerticalIcon}
        ref={documentMenu.refs.trigger}
        label={`Acciones de «${props.title}»`}
        aria-haspopup="true"
        aria-expanded={documentMenu.open()}
        onClick={documentMenu.toggle}
      />
      <MenuPanel
        ref={(element) => {
          documentMenu.refs.menu = element;
        }}
        onToggle={documentMenu.onToggle}
      >
        <Show
          when={documentMenu.confirming()}
          fallback={
            <>
              <MenuItem
                icon={documentMenu.pin.pinned() ? PinOffIcon : PinIcon}
                label={documentMenu.pin.label()}
                onClick={documentMenu.togglePin}
              />
              <MenuItem
                icon={
                  documentMenu.offlineCopy.downloaded()
                    ? CloudOffIcon
                    : DownloadIcon
                }
                label={documentMenu.offlineCopy.label()}
                description={
                  documentMenu.offlineCopy.downloaded()
                    ? 'Borra la copia de este dispositivo'
                    : 'Guarda el texto, los comentarios y las imágenes'
                }
                onClick={documentMenu.toggleOfflineCopy}
              />
              <Show when={props.isAdmin}>
                <MenuItem
                  icon={PencilIcon}
                  label="Editar"
                  description={
                    documentMenu.online()
                      ? 'Abre el editor con el borrador'
                      : 'Requiere conexión'
                  }
                  disabled={!documentMenu.online()}
                  onClick={documentMenu.edit}
                />
                <MenuItem
                  icon={TagIcon}
                  label="Etiquetas"
                  description={
                    documentMenu.online()
                      ? 'Elige de la lista del espacio'
                      : 'Requiere conexión'
                  }
                  disabled={!documentMenu.online()}
                  onClick={documentMenu.editLabels}
                />
                <MenuItem
                  icon={UploadIcon}
                  label="Reemplazar documento"
                  description={
                    documentMenu.online()
                      ? 'Sube otro archivo con el mismo id'
                      : 'Requiere conexión'
                  }
                  disabled={!documentMenu.online()}
                  onClick={documentMenu.replace}
                />
                <MenuItem
                  icon={ArchiveIcon}
                  label="Archivar"
                  description={
                    documentMenu.online() ? undefined : 'Requiere conexión'
                  }
                  disabled={!documentMenu.online()}
                  danger
                  onClick={documentMenu.askArchive}
                />
              </Show>
            </>
          }
        >
          <MenuConfirm
            message="Se oculta de la home. Sus comentarios se conservan y reaparecen si lo vuelves a subir."
            confirmLabel="Archivar"
            confirmIcon={ArchiveIcon}
            busy={documentMenu.busy()}
            onConfirm={() => void documentMenu.archive()}
            onCancel={documentMenu.cancelArchive}
          />
        </Show>
      </MenuPanel>
    </>
  );
}
