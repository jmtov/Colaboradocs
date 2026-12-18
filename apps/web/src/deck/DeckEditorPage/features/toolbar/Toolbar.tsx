import { useOverlay } from '@colaboradocs/review-ui';
import { Button, Menu } from '@enrique/ui';
import ArrowDownIcon from 'lucide-solid/icons/arrow-down';
import GridIcon from 'lucide-solid/icons/grid-3x3';
import RedoIcon from 'lucide-solid/icons/redo-2';
import SlidersIcon from 'lucide-solid/icons/sliders-horizontal';
import TrashIcon from 'lucide-solid/icons/trash';
import UndoIcon from 'lucide-solid/icons/undo-2';
import UploadIcon from 'lucide-solid/icons/upload';
import { Show } from 'solid-js';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import { viewStore } from '@/deck/DeckEditorPage/features/preview/view.store';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import PrimaryAction from '@/shared/ui/PrimaryAction/PrimaryAction';
import type { EditorActions } from '../../DeckEditorPage.hooks';
import DeckSettingsSheet from './components/DeckSettingsSheet/DeckSettingsSheet';
import { useDeckFiles } from './Toolbar.hooks';
import styles from './Toolbar.module.css';

type Props = { actions: EditorActions };

const SAVE_LABELS = {
  idle: '',
  saving: 'Guardando…',
  saved: 'Borrador guardado',
  error: 'No se pudo guardar',
} as const;

export default function Toolbar(props: Props) {
  const files = useDeckFiles();
  const overlay = useOverlay();
  return (
    <>
      <IslandBar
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
            <Menu
              label={'Opciones'}
              groups={[
                {
                  items: [
                    {
                      label: 'Configuración de la presentación',
                      description: 'Tema y variante',
                      icon: SlidersIcon,
                      onSelect: () => void overlay.sheet(DeckSettingsSheet, {}),
                    },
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
      <input
        ref={files.setImportInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={files.onImport}
      />
      <Show when={files.message()}>
        {(text) => <span class={styles.message}>{text()}</span>}
      </Show>
    </>
  );
}
