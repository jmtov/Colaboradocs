import type { Label } from '@colaboradocs/review-core';
import { MenuConfirm, MenuItem, MenuPanel } from '@colaboradocs/review-ui';
import { Button } from '@enrique/ui';
import ArchiveIcon from 'lucide-solid/icons/archive';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import TagIcon from 'lucide-solid/icons/tag';
import { Show } from 'solid-js';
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

  return (
    <>
      <Button
        icon={EllipsisVerticalIcon}
        ref={menu.refs.trigger}
        label={`Acciones de «${props.title}»`}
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
              <MenuItem
                icon={menu.pin.pinned() ? PinOffIcon : PinIcon}
                label={menu.pin.label()}
                onClick={menu.togglePin}
              />
              <Show when={props.isAdmin}>
                <MenuItem
                  icon={PencilIcon}
                  label="Editar"
                  description={
                    menu.online()
                      ? 'Abre el editor de la presentación'
                      : 'Requiere conexión'
                  }
                  disabled={!menu.online()}
                  onClick={menu.edit}
                />
                <MenuItem
                  icon={TagIcon}
                  label="Etiquetas"
                  description={
                    menu.online()
                      ? 'Elige de la lista del espacio'
                      : 'Requiere conexión'
                  }
                  disabled={!menu.online()}
                  onClick={menu.editLabels}
                />
                <MenuItem
                  icon={ArchiveIcon}
                  label="Archivar"
                  description={menu.online() ? undefined : 'Requiere conexión'}
                  disabled={!menu.online()}
                  danger
                  onClick={menu.askArchive}
                />
              </Show>
            </>
          }
        >
          <MenuConfirm
            message="Se oculta de la home. Sus comentarios se conservan."
            confirmLabel="Archivar"
            confirmIcon={ArchiveIcon}
            busy={menu.busy()}
            onConfirm={() => void menu.archive()}
            onCancel={menu.cancelArchive}
          />
        </Show>
      </MenuPanel>
    </>
  );
}
