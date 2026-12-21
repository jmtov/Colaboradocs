import type { DeckListItem } from '@colaboradocs/deck-core';
import type {
  DocumentListItem,
  EventListItem,
} from '@colaboradocs/review-core';
import { TabContent } from '@enrique/ui';
import { Match, Show, Switch } from 'solid-js';
import HomeShell from '@/home/HomeShell/HomeShell';
import {
  type HomeTab,
  search,
  tasksScopeFromSearch,
} from '@/shared/router/router';
import TasksTab from '@/task/components/TasksTab/TasksTab';
import DecksTab from './components/DecksTab/DecksTab';
import DocumentsTab from './components/DocumentsTab/DocumentsTab';
import EventsTab from './components/EventsTab/EventsTab';
import LabelsTab from './components/LabelsTab/LabelsTab';
import ListPlaceholder from './components/ListPlaceholder/ListPlaceholder';
import PinnedSection from './components/PinnedSection/PinnedSection';
import { TAB_ORDER } from './HomePage.constants';
import { useHomePage } from './HomePage.hooks';

type Props = {
  name: string;
  /** Qué tab se muestra: documentos, presentaciones, tareas o etiquetas. */
  tab: HomeTab;
  /** Sin definir mientras llegan o si fallaron: el marco se ve igual y el tab muestra su estado. */
  documents?: DocumentListItem[];
  decks?: DeckListItem[];
  /** La lista de documentos no pudo cargarse. */
  failed?: boolean;
  /** Volver a pedir la lista de documentos. */
  onRetry?: () => void;
  /** La lista de presentaciones no pudo cargarse; `onDecksChange` la vuelve a pedir. */
  decksFailed?: boolean;
  /** Tras archivar una presentación: volver a pedir la lista. */
  onDecksChange?: () => void;
  events?: EventListItem[];
  eventsFailed?: boolean;
  onEventsChange?: () => void;
};

/** La home: el marco con los tabs y, debajo, la lista del tab que toca. */
export default function HomePage(props: Props) {
  const home = useHomePage();

  return (
    <HomeShell
      name={props.name}
      tab={props.tab}
      hasDecks={(props.decks?.length ?? 0) > 0}
      alwaysShowDecks={home.isAdmin()}
      offline={home.offline()}
      showEvents={home.isAdmin() || (props.events?.length ?? 0) > 0}
      pinned={
        <PinnedSection
          documents={props.documents ?? []}
          decks={props.decks ?? []}
          isAdmin={home.isAdmin()}
          onDecksChange={() => props.onDecksChange?.()}
        />
      }
    >
      <TabContent current={props.tab} order={TAB_ORDER}>
        {(shown) => (
          <Switch>
            <Match when={shown() === 'documents'}>
              <Show
                when={props.documents}
                fallback={
                  <ListPlaceholder
                    failed={props.failed ?? false}
                    subject="los documentos"
                    onRetry={() => props.onRetry?.()}
                  />
                }
              >
                {(documents) => (
                  <DocumentsTab
                    documents={documents()}
                    isAdmin={home.isAdmin()}
                  />
                )}
              </Show>
            </Match>
            <Match when={shown() === 'decks'}>
              <Show
                when={props.decks}
                fallback={
                  <ListPlaceholder
                    failed={props.decksFailed ?? false}
                    subject="las presentaciones"
                    onRetry={() => props.onDecksChange?.()}
                  />
                }
              >
                {(decks) => (
                  <DecksTab
                    decks={decks()}
                    isAdmin={home.isAdmin()}
                    onChange={() => props.onDecksChange?.()}
                  />
                )}
              </Show>
            </Match>
            <Match when={shown() === 'tasks'}>
              {/* Mías y Equipo van dentro del tab: la barra se queda al cambiar de vista y solo se desliza la lista. */}
              <TasksTab scope={tasksScopeFromSearch(search())} />
            </Match>
            <Match when={shown() === 'events'}>
              <Show
                when={props.events}
                fallback={
                  <ListPlaceholder
                    failed={props.eventsFailed ?? false}
                    subject="los eventos"
                    onRetry={() => props.onEventsChange?.()}
                  />
                }
              >
                {(events) => (
                  <EventsTab events={events()} isAdmin={home.isAdmin()} />
                )}
              </Show>
            </Match>
            <Match when={shown() === 'labels'}>
              <LabelsTab />
            </Match>
          </Switch>
        )}
      </TabContent>
    </HomeShell>
  );
}
