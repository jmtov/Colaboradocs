import type { DocumentContent } from '@colaboradocs/review-core';
import { BlockLayer } from '@colaboradocs/review-ui';
import UserIcon from 'lucide-solid/icons/user';
import UsersIcon from 'lucide-solid/icons/users';
import { For, Show } from 'solid-js';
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
import HowToReview from '@/shared/ui/HowToReview/HowToReview';
import DocumentTaskList from './components/DocumentTaskList/DocumentTaskList';
import { useDocumentPage } from './DocumentPage.hooks';
import styles from './DocumentPage.module.css';

export default function DocumentPage(props: {
  content: DocumentContent;
  /** Hay más documentos: se muestra el enlace de regreso a la home. */
  multiple?: boolean;
}) {
  const page = useDocumentPage(() => props.content);
  const access = useDocumentAccess(() => props.content.id);

  return (
    <>
      <TopBar
        documentId={props.content.id}
        documentName={props.content.shortName ?? props.content.title}
        showBack={props.multiple}
        currentLabel={page.currentLabel()}
        currentHeading={page.currentHeading()}
        onOpenContents={page.openContents}
        onPrint={page.print}
        onCall={page.openCall}
      />
      <div class={styles.page}>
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
            title="Responsable"
            icon={UserIcon}
            people={page.peopleOf(props.content.owner)}
            onOpen={page.openPerson}
          />
        </Show>
        <Show when={page.peopleOf(props.content.attendees).length > 0}>
          <PeopleCards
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
      <hr class={styles.divider} />
      <div class={styles.page}>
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
        <DocumentTaskList documentId={props.content.id} />
        <SourcesFooter
          title={props.content.title}
          version={props.content.version}
          updated={props.content.updated}
          sources={props.content.sources}
        />
      </div>
      <HowToReview />
      <ReviewNavigation navigation={page.navigation} />
    </>
  );
}
