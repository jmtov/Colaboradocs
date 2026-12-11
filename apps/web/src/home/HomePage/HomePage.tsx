import type { DeckListItem } from '@colaboradocs/deck-core';
import type { DocumentListItem } from '@colaboradocs/review-core';
import { Match, Switch } from 'solid-js';
import TasksTab from '@/home/HomePage/components/TasksTab/TasksTab';
import HomeShell from '@/home/HomeShell/HomeShell';
import {
  type HomeTab,
  search,
  tasksScopeFromSearch,
} from '@/shared/router/router';
import TabContent from '@/shared/ui/TabContent/TabContent';
import DecksTab from './components/DecksTab/DecksTab';
import DocumentsTab from './components/DocumentsTab/DocumentsTab';
import LabelsTab from './components/LabelsTab/LabelsTab';
import PinnedSection from './components/PinnedSection/PinnedSection';
import { TAB_ORDER } from './HomePage.constants';
import { useHomePage } from './HomePage.hooks';

type Props = {
  name: string;
  /** Qué tab se muestra: documentos, presentaciones, tareas o etiquetas. */
  tab: HomeTab;
  documents: DocumentListItem[];
  decks: DeckListItem[];
  /** Tras archivar una presentación: volver a pedir la lista. */
  onDecksChange?: () => void;
};

/** La home: el marco con los tabs y, debajo, la lista del tab que toca. */
export default function HomePage(props: Props) {
  const home = useHomePage();

  return (
    <HomeShell
      name={props.name}
      tab={props.tab}
      hasDecks={props.decks.length > 0}
      alwaysShowDecks={home.isAdmin()}
      offline={home.offline()}
      pinned={
        <PinnedSection
          documents={props.documents}
          decks={props.decks}
          isAdmin={home.isAdmin()}
          onDecksChange={() => props.onDecksChange?.()}
        />
      }
    >
      <TabContent current={props.tab} order={TAB_ORDER}>
        {(shown) => (
          <Switch>
            <Match when={shown() === 'documents'}>
              <DocumentsTab
                documents={props.documents}
                isAdmin={home.isAdmin()}
              />
            </Match>
            <Match when={shown() === 'decks'}>
              <DecksTab
                decks={props.decks}
                isAdmin={home.isAdmin()}
                onChange={() => props.onDecksChange?.()}
              />
            </Match>
            <Match when={shown() === 'tasks'}>
              {/* Mías y Equipo van dentro del tab: la barra se queda al cambiar de vista y solo se desliza la lista. */}
              <TasksTab scope={tasksScopeFromSearch(search())} />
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
