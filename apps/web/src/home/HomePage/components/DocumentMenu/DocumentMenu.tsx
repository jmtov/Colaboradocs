import type { Label } from '@colaboradocs/review-core';
import {
  Button,
  MenuConfirm,
  MenuItem,
  MenuPanel,
} from '@colaboradocs/review-ui';
import ArchiveIcon from 'lucide-solid/icons/archive';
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

/** Menú de un documento: fijarlo (todas las personas) y, para admins, editarlo, etiquetarlo, reemplazar el archivo o archivarlo. */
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
        aria-label={`Acciones de «${props.title}»`}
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
              <Show when={props.isAdmin}>
                <MenuItem
                  icon={PencilIcon}
                  label="Editar"
                  description="Abre el editor con el borrador"
                  onClick={documentMenu.edit}
                />
                <MenuItem
                  icon={TagIcon}
                  label="Etiquetas"
                  description="Elige de la lista del espacio"
                  onClick={documentMenu.editLabels}
                />
                <MenuItem
                  icon={UploadIcon}
                  label="Reemplazar documento"
                  description="Sube otro archivo con el mismo id"
                  onClick={documentMenu.replace}
                />
                <MenuItem
                  icon={ArchiveIcon}
                  label="Archivar"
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
