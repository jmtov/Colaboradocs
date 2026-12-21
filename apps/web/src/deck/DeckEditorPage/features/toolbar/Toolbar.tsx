import { Button, Menu, SafeArea, useOverlay } from '@enrique/ui';
import ArrowDownIcon from 'lucide-solid/icons/arrow-down';
import GridIcon from 'lucide-solid/icons/grid-3x3';
import LayersIcon from 'lucide-solid/icons/layers';
import RedoIcon from 'lucide-solid/icons/redo-2';
import SlidersIcon from 'lucide-solid/icons/sliders-horizontal';
import SquarePenIcon from 'lucide-solid/icons/square-pen';
import TrashIcon from 'lucide-solid/icons/trash';
import UndoIcon from 'lucide-solid/icons/undo-2';
import UploadIcon from 'lucide-solid/icons/upload';
import UsersIcon from 'lucide-solid/icons/users';
import { Show } from 'solid-js';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import { viewStore } from '@/deck/DeckEditorPage/features/preview/view.store';
import ActionIsland from '@/shared/ui/ActionIsland/ActionIsland';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import PrimaryAction from '@/shared/ui/PrimaryAction/PrimaryAction';
import type { EditorActions } from '../../DeckEditorPage.hooks';
import DeckSettingsSheet from './components/DeckSettingsSheet/DeckSettingsSheet';
import { useDeckFiles } from './Toolbar.hooks';
import styles from './Toolbar.module.css';
import { useToolSheets } from './ToolSheets.hooks';

type Props = {
  actions: EditorActions;
  /** La barra de arriba (con el área segura dentro), para que quien la monta mida lo que tapa. */
  topRef?: (element: HTMLDivElement) => void;
  /** La barra flotante de abajo, para que quien la monta mida lo que tapa. */
  dockRef?: (element: HTMLDivElement) => void;
};

const SAVE_LABELS = {
  idle: '',
  saving: 'Guardando…',
  saved: 'Borrador guardado',
  error: 'No se pudo guardar',
} as const;

/** Deshacer y rehacer, en la barra de abajo. */
function UndoRedo() {
  return (
    <>
      <Button
        variant="ghost"
        icon={UndoIcon}
        size="sm"
        data-flat
        disabled={deckStore.history().past.length === 0}
        label="Deshacer (Cmd+Z)"
        onClick={() => deckStore.undo()}
      />
      <Button
        variant="ghost"
        icon={RedoIcon}
        size="sm"
        data-flat
        disabled={deckStore.history().future.length === 0}
        label="Rehacer (Cmd+Mayús+Z)"
        onClick={() => deckStore.redo()}
      />
    </>
  );
}

export default function Toolbar(props: Props) {
  const files = useDeckFiles();
  const overlay = useOverlay();
  const tools = useToolSheets();
  return (
    <>
      <div class={styles.top} ref={(el) => props.topRef?.(el)}>
        <IslandBar
          fade={false}
          back={{
            label: 'Volver a la presentación, en esta slide',
            onClick: props.actions.view,
          }}
          title={deckStore.deck.title}
          status={
            <>
              <Show when={deckStore.issues().length > 0}>
                <span
                  class={styles.issues}
                  title={deckStore
                    .issues()
                    .map((i) => `${i.path}: ${i.message}`)
                    .join('\n')}
                >
                  {deckStore.issues().length}{' '}
                  {deckStore.issues().length === 1 ? 'problema' : 'problemas'}
                </span>{' '}
              </Show>
              {props.actions.error() ?? SAVE_LABELS[props.actions.saveState()]}
            </>
          }
          actions={
            <>
              <Menu
                label={'Opciones'}
                groups={[
                  {
                    items: [
                      {
                        label: 'Configuración de la presentación',
                        description: 'Tema y variante',
                        icon: SlidersIcon,
                        onSelect: () =>
                          void overlay.sheet(DeckSettingsSheet, {}),
                      },
                      ...(props.actions.canManage()
                        ? [
                            {
                              label: 'Quién puede editar',
                              description: 'Personas y etiquetas',
                              icon: UsersIcon,
                              onSelect: props.actions.chooseEditors,
                            },
                          ]
                        : []),
                    ],
                  },
                  {
                    label: 'Vista',
                    items: [
                      {
                        label: 'Ver celdas',
                        description:
                          'Dibuja columnas, filas y celdas en la vista previa',
                        icon: GridIcon,
                        checked: viewStore.showCells(),
                        onSelect: () => viewStore.toggleCells(),
                      },
                    ],
                  },
                  {
                    label: 'Archivo',
                    items: [
                      {
                        label: 'Importar JSON…',
                        icon: UploadIcon,
                        onSelect: () => files.importInput()?.click(),
                      },
                      {
                        label: 'Exportar JSON',
                        icon: ArrowDownIcon,
                        onSelect: files.exportDeck,
                      },
                    ],
                  },
                  {
                    items: [
                      {
                        label: 'Descartar cambios',
                        description: 'Vuelve a lo último publicado',
                        icon: TrashIcon,
                        tone: 'danger' as const,
                        onSelect: props.actions.discard,
                      },
                    ],
                  },
                ]}
              />
              <PrimaryAction
                icon={UploadIcon}
                text="Publicar"
                disabled={props.actions.publishing()}
                onClick={props.actions.publish}
              />
            </>
          }
        />
        <Show when={files.message()}>
          {(text) => <span class={styles.message}>{text()}</span>}
        </Show>
      </div>
      {/* Barra flotante abajo (al alcance del pulgar, en cualquier pantalla): lista y campos viven en hojas. */}
      <SafeArea
        edges={['bottom']}
        class={styles.dock}
        ref={(el) => props.dockRef?.(el)}
      >
        <ActionIsland>
          <UndoRedo />
          <Button
            variant="ghost"
            icon={LayersIcon}
            size="sm"
            data-flat
            onClick={tools.openSlides}
          >
            Slides
          </Button>
          <Button
            variant="ghost"
            icon={SquarePenIcon}
            size="sm"
            data-flat
            onClick={tools.openFields}
          >
            Campos
          </Button>
        </ActionIsland>
      </SafeArea>
      <input
        ref={files.setImportInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={files.onImport}
      />
    </>
  );
}
