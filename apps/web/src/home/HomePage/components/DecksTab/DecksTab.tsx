import type { DeckListItem } from '@colaboradocs/deck-core';
import { For, Show } from 'solid-js';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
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
          <GridMessage>Todavía no hay presentaciones.</GridMessage>
        </Show>
        <Show when={props.decks.length > 0 && tab.visible().length === 0}>
          <GridMessage>
            Ninguna presentación coincide.{' '}
            <button
              type="button"
              class={styles.clearFilter}
              onClick={tab.clearFilter}
            >
              Quitar el filtro
            </button>
          </GridMessage>
        </Show>
        <Show when={props.isAdmin}>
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
