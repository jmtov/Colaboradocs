import type { Deck as DeckData, Theme } from '@colaboradocs/deck-core';
import { Button, Menu, SafeArea } from '@enrique/ui';
import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import ChevronUpIcon from 'lucide-solid/icons/chevron-up';
import LinkIcon from 'lucide-solid/icons/link';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import { createSignal, Show } from 'solid-js';
import Deck from '@/deck/Deck/Deck';
import DeckStage, { useBarSizes } from '@/deck/DeckStage/DeckStage';
import { DECKS_PATH, slideFromSearch } from '@/shared/router/router';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import PrimaryAction from '@/shared/ui/PrimaryAction/PrimaryAction';
import { useBarHidden } from '../DeckPage.hooks';
import type { DeckFiles } from '../deck.utils';
import styles from './DeckViewer.module.css';

type Props = {
  deck: DeckData;
  theme: Theme;
  files: DeckFiles;
  /** Admins y quienes la editan ven «Editar». */
  canEdit: boolean;
  /** Abre el editor en esa slide (desde 1). */
  onEdit: (slide: number) => void;
  /** Abierta con un enlace, sin sesión: sin «volver a las presentaciones». */
  shared?: boolean;
  /** Abre «Compartir con enlace» (quien edita). */
  onShare?: () => void;
};

/**
 * El visor de una presentación: el deck a pantalla completa y, encima, la barra de arriba (o, si se oculta, solo
 * el botón para volver a mostrarla). Mismo lienzo que el editor (`DeckStage`).
 */
export default function DeckViewer(props: Props) {
  const bar = useBarHidden();
  const sizes = useBarSizes();
  // La slide que se ve (desde 1), para abrir el editor en ella; `?slide=N` fija la de arranque.
  const start = slideFromSearch(window.location.search) ?? 1;
  const [slide, setSlide] = createSignal(start);

  return (
    <DeckStage
      sizes={sizes}
      barTop={!bar.hidden()}
      barBottom={false}
      deck={
        <Deck
          deck={props.deck}
          theme={props.theme}
          files={props.files}
          autofocus
          initialIndex={start - 1}
          onSlide={(index) => setSlide(index + 1)}
        />
      }
      bars={
        <Show
          when={!bar.hidden()}
          fallback={
            <SafeArea edges={['top', 'right']} class={styles.reveal}>
              <div class={styles.revealButton}>
                <Button
                  icon={ChevronDownIcon}
                  size="sm"
                  label="Mostrar la barra"
                  onClick={bar.show}
                />
              </div>
            </SafeArea>
          }
        >
          <div class={styles.top} ref={sizes.top.ref}>
            <IslandBar
              fade={false}
              notices={!props.shared}
              back={
                props.shared
                  ? undefined
                  : {
                      label: 'Volver a las presentaciones',
                      href: DECKS_PATH,
                    }
              }
              title={<span class={styles.barTitle}>{props.deck.title}</span>}
              actions={
                <>
                  <Show when={props.canEdit}>
                    <PrimaryAction
                      icon={PencilIcon}
                      text="Editar"
                      label="Editar la presentación"
                      onClick={() => props.onEdit(slide())}
                    />
                  </Show>
                  <Menu
                    label="Más opciones de la presentación"
                    items={[
                      ...(props.onShare
                        ? [
                            {
                              icon: LinkIcon,
                              label: 'Compartir con enlace',
                              onSelect: props.onShare,
                            },
                          ]
                        : []),
                      {
                        icon: ChevronUpIcon,
                        label: 'Ocultar la barra',
                        onSelect: bar.hide,
                      },
                    ]}
                  />
                </>
              }
            />
          </div>
        </Show>
      }
    />
  );
}
