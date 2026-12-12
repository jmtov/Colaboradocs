import type { DeckListItem } from '@colaboradocs/deck-core';
import PresentationIcon from 'lucide-solid/icons/presentation';
import SearchXIcon from 'lucide-solid/icons/search-x';
import XIcon from 'lucide-solid/icons/x';
import { For, Show } from 'solid-js';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import StateCard from '@/shared/ui/StateCard/StateCard';
import AddCard from '../AddCard/AddCard';
import CardGrid from '../CardGrid/CardGrid';
import DeckCard from '../DeckCard/DeckCard';
import GridMessage from '../GridMessage/GridMessage';
import { useDecksTab } from './DecksTab.hooks';
import styles from './DecksTab.module.css';

type Props = {
  decks: DeckListItem[];
  isAdmin: boolean;
  /** Tras archivar una presentación: volver a pedir la lista. */
  onChange: () => void;
};

/** El tab de presentaciones: buscador, filtro por etiqueta y las tarjetas; los admins pueden crear una nueva. */
export default function DecksTab(props: Props) {
  const tab = useDecksTab(() => props.decks);
  /** Con filtro y sin coincidencias, «Nueva presentación» sobra: la salida es quitar el filtro. */
  const noMatches = () => props.decks.length > 0 && tab.visible().length === 0;
  const filtering = () => tab.visible().length !== props.decks.length;

  return (
    <section class={styles.section}>
      <ListFilter
        summary={
          filtering()
            ? `${tab.visible().length} de ${props.decks.length}`
            : null
        }
        placeholder="Buscar presentaciones"
        query={tab.query()}
        onQuery={tab.setQuery}
        canFilter={tab.labels().length > 0}
        onOpenFilters={() => void tab.openFilters()}
        activeLabel={tab.activeLabel()}
        onClear={tab.clearFilters}
      />
      <CardGrid>
        <For each={tab.visible()}>
          {(deck) => (
            <DeckCard
              deck={deck}
              isAdmin={props.isAdmin}
              onChange={props.onChange}
            />
          )}
        </For>
        <Show when={props.decks.length === 0 && !props.isAdmin}>
          <GridMessage>
            <StateCard
              icon={PresentationIcon}
              title="Todavía no hay presentaciones"
              description="Aparecerán aquí cuando se publiquen."
            />
          </GridMessage>
        </Show>
        <Show when={noMatches()}>
          <GridMessage>
            <StateCard
              compact
              icon={SearchXIcon}
              title="Ninguna presentación coincide"
              description="Cambia los filtros para ver otros resultados."
              action={{
                label: 'Quitar el filtro',
                icon: XIcon,
                onClick: tab.clearFilter,
              }}
            />
          </GridMessage>
        </Show>
        <Show when={props.isAdmin && !noMatches()}>
          <AddCard
            label="Nueva presentación"
            hint="Desde cero o un JSON"
            onClick={tab.openNewDeck}
          />
        </Show>
      </CardGrid>
    </section>
  );
}
