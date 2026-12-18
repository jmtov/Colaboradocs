import type { DocumentContent } from '@colaboradocs/review-core';
import { BlockLayer, useReview } from '@colaboradocs/review-ui';
import FileTextIcon from 'lucide-solid/icons/file-text';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import UserIcon from 'lucide-solid/icons/user';
import UsersIcon from 'lucide-solid/icons/users';
import { For, Match, onMount, Show, Switch } from 'solid-js';
import { credits } from '@/document/access.utils';
import Hero from '@/document/DocumentPage/components/Hero/Hero';
import PeopleCards from '@/document/DocumentPage/components/PeopleCards/PeopleCards';
import ReviewNavigation from '@/document/DocumentPage/components/ReviewNavigation/ReviewNavigation';
import ReviewSummary from '@/document/DocumentPage/components/ReviewSummary/ReviewSummary';
import SectionCards from '@/document/DocumentPage/components/SectionCards/SectionCards';
import SectionView from '@/document/DocumentPage/components/SectionView/SectionView';
import SideNav from '@/document/DocumentPage/components/SideNav/SideNav';
import SourcesFooter from '@/document/DocumentPage/components/SourcesFooter/SourcesFooter';
import TopBar from '@/document/DocumentPage/components/TopBar/TopBar';
import { useDocumentAccess } from '@/document/hooks/documentAccess.hooks';
import {
  type DocumentSection,
  documentSectionFromSearch,
  documentSectionPath,
  search,
} from '@/shared/router/router';
import HowToReview from '@/shared/ui/HowToReview/HowToReview';
import PresenceDock from '@/shared/ui/PresenceDock/PresenceDock';
import TabContent from '@/shared/ui/TabContent/TabContent';
import Tabs from '@/shared/ui/Tabs/Tabs';
import TasksTab from '@/task/components/TasksTab/TasksTab';
import { useDocumentPage } from './DocumentPage.hooks';
import styles from './DocumentPage.module.css';

/** Las partes del documento, de izquierda a derecha: decide hacia dónde se desliza el contenido al cambiar de tab. */
const SECTION_ORDER: Record<DocumentSection, number> = {
  content: 0,
  tasks: 1,
};

export default function DocumentPage(props: {
  content: DocumentContent;
  /** Hay más documentos: se muestra el enlace de regreso a la home. */
  multiple?: boolean;
}) {
  const page = useDocumentPage(() => props.content);
  const access = useDocumentAccess(() => props.content.id);
  const review = useReview();
  // Las tareas se piden al entrar: el tab lleva su cuenta aunque se esté leyendo el contenido.
  onMount(() => void review.tasks.loadForDocument(props.content.id));

  return (
    <>
      <TopBar
        documentId={props.content.id}
        documentTitle={props.content.title}
        documentName={props.content.shortName ?? props.content.title}
        showBack={props.multiple}
        currentLabel={page.currentLabel()}
        currentHeading={page.currentHeading()}
        onOpenContents={page.openContents}
        onPrint={page.print}
        onCall={page.openCall}
      />
      <div class={`${styles.page} ${styles.head}`}>
        <Hero
          title={props.content.title}
          version={props.content.version}
          type={props.content.type}
          eyebrow={props.content.eyebrow}
          lead={props.content.lead ?? props.content.description}
          credits={credits(access.access())}
          onCredits={page.navigation.openVersions}
        />
        <Show when={page.peopleOf(props.content.owner).length > 0}>
          <PeopleCards
            inset
            title="Responsable"
            icon={UserIcon}
            people={page.peopleOf(props.content.owner)}
            onOpen={page.openPerson}
          />
        </Show>
        <Show when={page.peopleOf(props.content.attendees).length > 0}>
          <PeopleCards
            inset
            title="Participantes"
            icon={UsersIcon}
            people={page.peopleOf(props.content.attendees)}
            onOpen={page.openPerson}
          />
        </Show>
        <SectionCards
          sections={page.sections}
          pending={page.pending}
          onGo={page.goTo}
        />
        <ReviewSummary
          tiles={[
            {
              label: 'Versión',
              value: props.content.version,
              onClick: page.navigation.openVersions,
            },
            {
              label: 'Pendientes',
              value: String(page.totalPending),
              onClick: () => page.navigation.openList('pending'),
            },
            {
              label: 'Hilos abiertos',
              value: page.openThreads(),
              onClick: () => page.navigation.openList('threads'),
            },
            {
              label: 'Bloques con OK',
              value: page.approvedBlocks(),
              onClick: () => page.navigation.openList('approved'),
            },
          ]}
        />
      </div>
      <div class={styles.tabs}>
        <Tabs
          label="Partes del documento"
          roomy
          current={documentSectionFromSearch(search())}
          tabs={[
            {
              key: 'content',
              label: 'Contenido',
              href: documentSectionPath(props.content.id, 'content'),
              icon: FileTextIcon,
            },
            {
              key: 'tasks',
              label: 'Tareas',
              href: documentSectionPath(props.content.id, 'tasks'),
              icon: ListChecksIcon,
              count: review.tasks.documentTasks()?.length ?? null,
            },
          ]}
        />
      </div>
      <div class={styles.page}>
        <TabContent
          current={documentSectionFromSearch(search())}
          order={SECTION_ORDER}
        >
          {(shown) => (
            <Switch>
              <Match when={shown() === 'content'}>
                <div class={styles.shell}>
                  <SideNav
                    sections={page.sections}
                    currentId={page.currentId()}
                    onGo={page.goTo}
                  />
                  <main
                    class={styles.main}
                    ref={(element) =>
                      element.addEventListener('click', page.onContentClick)
                    }
                  >
                    <BlockLayer>
                      <For each={page.sections}>
                        {(section) => (
                          <SectionView
                            section={section}
                            glossaryTerms={props.content.glossaryTerms}
                            peopleTerms={props.content.peopleTerms}
                          />
                        )}
                      </For>
                    </BlockLayer>
                  </main>
                </div>
              </Match>
              <Match when={shown() === 'tasks'}>
                {/* La misma lista que la de Tareas de la home, con este documento fijo. */}
                <div class={styles.tasks}>
                  <TasksTab scope="team" documentId={props.content.id} />
                </div>
              </Match>
            </Switch>
          )}
        </TabContent>
        <SourcesFooter
          title={props.content.title}
          version={props.content.version}
          updated={props.content.updated}
          sources={props.content.sources}
        />
      </div>
      <HowToReview />
      {/* La barra de recorrido ocupa el borde inferior: mientras está, las caras se quitan. */}
      <Show when={!page.navigation.barKind()}>
        <PresenceDock documentId={props.content.id} />
      </Show>
      <ReviewNavigation navigation={page.navigation} />
    </>
  );
}
