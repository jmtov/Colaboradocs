import { PinGate, ReviewProvider } from '@colaboradocs/review-ui';
import { EmptyState, OverlayProvider, TooltipHost } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import FileXIcon from 'lucide-solid/icons/file-x';
import { lazy, Match, Show, Suspense, Switch } from 'solid-js';
import DeckPage from '@/deck/DeckPage/DeckPage';
import DeckStageSkeleton from '@/deck/DeckStage/DeckStageSkeleton';
import DocumentBar from '@/document/DocumentPage/DocumentBar/DocumentBar';
import DocumentPage from '@/document/DocumentPage/DocumentPage';
import DocumentSkeleton from '@/document/DocumentPage/DocumentSkeleton/DocumentSkeleton';
import EditorSkeleton from '@/document/EditorPage/EditorSkeleton/EditorSkeleton';
import ContactData from '@/event/components/ContactData/ContactData';
import EventPage from '@/event/EventPage/EventPage';
import EventMaterials from '@/home/EventMaterials/EventMaterials';
import HomePage from '@/home/HomePage/HomePage';
import LabelPage from '@/home/LabelPage/LabelPage';
import { renderPersonPhoto } from '@/person/PersonPhoto';
import SettingsPage from '@/settings/SettingsPage/SettingsPage';
import { type HomeTab, navigate } from '@/shared/router/router';
import {
  hasHeaderSection,
  registerNotices,
} from '@/shared/ui/HeaderSection/notices';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import NoticeToasts from '@/shared/ui/Notifications/NoticeToasts';
import { registerTaskOpener } from '@/shared/ui/Notifications/taskOpener';
import StatePage from '@/shared/ui/StatePage/StatePage';
import PersonSheet from '@/task/components/PersonSheet/PersonSheet';
import { useTaskActions } from '@/task/hooks/TaskActions.hooks';
import { useApp, useDocumentRoute, useHomeRoute } from './App.hooks';
import styles from './App.module.css';
import StatusBar from './StatusBar/StatusBar';
import { useUpdateNotice } from './UpdateNotice/UpdateNotice.hooks';

// Tiptap/ProseMirror (~350 kB) solo se descarga al abrir el editor.
const EditorPage = lazy(() => import('@/document/EditorPage/EditorPage'));
const DeckEditorPage = lazy(
  () => import('@/deck/DeckEditorPage/DeckEditorPage'),
);

/** Un documento: pide su contenido a la API al abrirlo. */
function DocumentRoute(props: { id: string }) {
  const route = useDocumentRoute(() => props.id);

  return (
    <Switch>
      <Match when={route.content.error && route.notFound()}>
        <NotFound />
      </Match>
      <Match when={route.content.error}>
        <>
          <DocumentBar />
          <StatePage>
            <LoadFailure
              subject="el documento"
              onRetry={() => void route.refetch()}
            />
          </StatePage>
        </>
      </Match>
      <Match when={route.content()} keyed>
        {(document) => (
          <DocumentPage content={document} multiple={route.multiple()} />
        )}
      </Match>
      <Match when={route.content.loading}>
        <DocumentSkeleton />
      </Match>
    </Switch>
  );
}

function NotFound() {
  return (
    <StatePage>
      <EmptyState
        icon={FileXIcon}
        title="No encontramos ese documento"
        action={{
          label: 'Ver todos los documentos',
          icon: ArrowLeftIcon,
          href: '/',
          onClick: () => navigate('/'),
        }}
      />
    </StatePage>
  );
}

/** La home (documentos, presentaciones o tareas, según el tab). El marco se ve siempre; cada lista pone su estado. */
function HomeRoute(props: { name: string; tab: HomeTab }) {
  const home = useHomeRoute(() => props.tab);

  return (
    <HomePage
      name={props.name}
      tab={props.tab}
      documents={home.documents() ?? undefined}
      decks={home.decks()}
      failed={home.failed()}
      decksFailed={home.decksFailed()}
      events={home.events()}
      eventsFailed={home.eventsFailed()}
      onEventsChange={() => void home.refetchEvents()}
      onRetry={home.retry}
      onDecksChange={() => void home.refetchDecks()}
    />
  );
}

// Las barras de aviso van dentro de cada encabezado (`HeaderSection`, de `shared/`): se le entrega el componente.
registerNotices(StatusBar);
registerTaskOpener(() => {
  const tasks = useTaskActions();
  return (task) => void tasks.open(task);
});

/** No pinta nada: avisa de la versión nueva (el hook necesita estar bajo el `OverlayProvider`). */
function UpdateWatcher() {
  useUpdateNotice();
  return null;
}

export default function App() {
  const app = useApp();

  // Tres avisos a la vez como máximo: al llegar otro, sale el más viejo.
  return (
    <OverlayProvider maxSnackbars={3}>
      <ReviewProvider
        documentId={app.documentId()}
        roleField={app.space()?.roleField}
        personSheet={PersonSheet}
        personAvatar={renderPersonPhoto}
      >
        <PinGate title={app.name()}>
          <div ref={app.refs.page} class={styles.page} data-phase={app.phase()}>
            <Switch>
              <Match when={app.homeTab()}>
                {/* Sin `keyed`: cambiar de tab no vuelve a armar el marco, solo cambia el contenido. */}
                {(tab) => <HomeRoute name={app.name()} tab={tab()} />}
              </Match>
              <Match when={app.settingsPage()}>
                {/* Sin `keyed`: cambiar de sección no vuelve a armar el marco, y así los tabs se animan. */}
                {(page) => (
                  <SettingsPage
                    page={page()}
                    contact={(reviewer) => <ContactData reviewer={reviewer} />}
                  />
                )}
              </Match>
              <Match when={app.labelId()} keyed>
                {(id) => <LabelPage id={id} />}
              </Match>
              <Match when={app.eventId()} keyed>
                {(id) => (
                  <EventPage
                    id={id}
                    materials={(event, isAdmin, onChange) => (
                      <EventMaterials
                        event={event}
                        isAdmin={isAdmin}
                        onChange={onChange}
                      />
                    )}
                  />
                )}
              </Match>
              <Match when={app.editId()} keyed>
                {/* keyed: al cambiar de documento se vuelve a pedir y armar todo */}
                {(id) => (
                  <Suspense fallback={<EditorSkeleton />}>
                    <EditorPage id={id} name={app.name()} />
                  </Suspense>
                )}
              </Match>
              <Match when={app.deckEditId()} keyed>
                {(id) => (
                  <Suspense
                    fallback={
                      <DeckStageSkeleton dock label="Abriendo el editor" />
                    }
                  >
                    <DeckEditorPage id={id} />
                  </Suspense>
                )}
              </Match>
              <Match when={app.deckId()} keyed>
                {(id) => <DeckPage id={id} />}
              </Match>
              <Match when={app.viewId()} keyed>
                {/* keyed: al cambiar de documento se vuelve a pedir y armar todo */}
                {(id) => <DocumentRoute id={id} />}
              </Match>
              <Match when={app.route().kind === 'missing'}>
                <NotFound />
              </Match>
            </Switch>
          </div>
          <NoticeToasts />
          <Show when={!hasHeaderSection()}>
            <StatusBar fixed />
          </Show>
        </PinGate>
      </ReviewProvider>
      <UpdateWatcher />
      <TooltipHost />
    </OverlayProvider>
  );
}
