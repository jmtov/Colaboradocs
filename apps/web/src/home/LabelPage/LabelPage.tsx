import { EmptyState, Menu, TabContent } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import CalendarIcon from 'lucide-solid/icons/calendar-check';
import FileTextIcon from 'lucide-solid/icons/file-text';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PresentationIcon from 'lucide-solid/icons/presentation';
import TagIcon from 'lucide-solid/icons/tag';
import TrashIcon from 'lucide-solid/icons/trash';
import UsersIcon from 'lucide-solid/icons/users';
import { For, Match, Show, Switch } from 'solid-js';
import PeopleCards from '@/document/DocumentPage/components/PeopleCards/PeopleCards';
import LabelBadge from '@/label/components/LabelBadge/LabelBadge';
import {
  LABELS_PATH,
  type LabelSection,
  labelSectionFromSearch,
  labelSectionPath,
  navigate,
  search,
} from '@/shared/router/router';
import Hero from '@/shared/ui/Hero/Hero';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import PrimaryAction from '@/shared/ui/PrimaryAction/PrimaryAction';
import Tabs from '@/shared/ui/Tabs/Tabs';
import TasksTab from '@/task/components/TasksTab/TasksTab';
import AddCard from '../HomePage/components/AddCard/AddCard';
import CardGrid from '../HomePage/components/CardGrid/CardGrid';
import DeckCard from '../HomePage/components/DeckCard/DeckCard';
import DocumentCard from '../HomePage/components/DocumentCard/DocumentCard';
import EventCard from '../HomePage/components/EventCard/EventCard';
import GridMessage from '../HomePage/components/GridMessage/GridMessage';
import { useLabelPage } from './LabelPage.hooks';
import styles from './LabelPage.module.css';

type Props = {
  id: string;
};

/** Las partes de la etiqueta, de izquierda a derecha: decide hacia dónde se desliza el contenido al cambiar de tab. */
const SECTION_ORDER: readonly LabelSection[] = [
  'documents',
  'decks',
  'tasks',
  'events',
];

/** La página de una etiqueta (un eje, un ciclo…): de qué trata, quién la cuida y, en tabs, lo que lleva (documentos, presentaciones, tareas y eventos). Un tab vacío se queda y ofrece crear lo primero. */
export default function LabelPage(props: Props) {
  const page = useLabelPage(() => props.id);

  return (
    <>
      <IslandBar
        titleAfterScroll
        back={{ label: 'Volver a las etiquetas', href: LABELS_PATH }}
        title={<span class={styles.barTitle}>{page.detail()?.name}</span>}
        actions={
          <Show when={page.detail() && (page.canEdit() || page.canRemove())}>
            <Show when={page.canEdit()}>
              <PrimaryAction
                icon={PencilIcon}
                text="Editar"
                label="Editar la etiqueta"
                onClick={() => void page.edit()}
              />
            </Show>
            <Show when={page.canRemove()}>
              <Menu
                label="Más opciones de la etiqueta"
                items={[
                  {
                    icon: TrashIcon,
                    label: 'Eliminar la etiqueta',
                    tone: 'danger',
                    onSelect: () => void page.remove(),
                  },
                ]}
              />
            </Show>
          </Show>
        }
      />
      <main class={styles.page}>
        <Switch>
          <Match when={page.notFound()}>
            <div class={styles.inner}>
              <EmptyState
                icon={TagIcon}
                title="Esta etiqueta ya no existe"
                action={{
                  label: 'Ver las etiquetas',
                  icon: ArrowLeftIcon,
                  href: LABELS_PATH,
                  onClick: () => navigate(LABELS_PATH),
                }}
              />
            </div>
          </Match>
          <Match when={page.failed()}>
            <div class={styles.inner}>
              <LoadFailure subject="la etiqueta" onRetry={page.retry} />
            </div>
          </Match>
          <Match when={page.detail()}>
            {(label) => (
              <>
                <div class={styles.top}>
                  <Hero
                    title={label().name}
                    version=""
                    eyebrow={page.groupName() ?? 'Etiqueta'}
                    lead={label().description ?? undefined}
                    mark={
                      <LabelBadge
                        large
                        icon={label().icon}
                        color={label().color}
                      />
                    }
                  />
                  <Show
                    when={page.people().length > 0}
                    fallback={<p class={styles.warning}>Sin responsable.</p>}
                  >
                    <PeopleCards
                      title="Personas"
                      defaultOpen
                      inset
                      icon={UsersIcon}
                      people={page.people().map((person) => ({
                        name: person.name,
                        municipality: person.roles.join(', '),
                        avatar: page.avatarUrl(person.id, person.avatarAt),
                      }))}
                      onOpen={(name) => {
                        const person = page
                          .people()
                          .find((item) => item.name === name);
                        if (person) page.openPerson(person);
                      }}
                    />
                  </Show>
                </div>

                <div class={styles.tabs}>
                  <Tabs
                    label="Lo que lleva la etiqueta"
                    roomy
                    current={labelSectionFromSearch(search())}
                    tabs={[
                      {
                        key: 'documents',
                        label: 'Documentos',
                        href: labelSectionPath(props.id, 'documents'),
                        icon: FileTextIcon,
                        count: page.documents().length,
                      },
                      {
                        key: 'decks',
                        label: 'Presentaciones',
                        href: labelSectionPath(props.id, 'decks'),
                        icon: PresentationIcon,
                        count: page.decks().length,
                      },
                      {
                        key: 'tasks',
                        label: 'Tareas',
                        href: labelSectionPath(props.id, 'tasks'),
                        icon: ListChecksIcon,
                        count: page.tasks().length,
                      },
                      {
                        key: 'events',
                        label: 'Eventos',
                        href: labelSectionPath(props.id, 'events'),
                        icon: CalendarIcon,
                        count: page.events().length,
                      },
                    ]}
                  />
                </div>
                <div class={`${styles.inner} ${styles.content}`}>
                  <TabContent
                    current={labelSectionFromSearch(search())}
                    order={SECTION_ORDER}
                  >
                    {(shown) => (
                      <Switch>
                        <Match when={shown() === 'documents'}>
                          <CardGrid>
                            <For each={page.documents()}>
                              {(document) => (
                                <DocumentCard
                                  document={document}
                                  isAdmin={page.isAdmin()}
                                />
                              )}
                            </For>
                            <AddCard
                              label="Nuevo documento"
                              hint={
                                page.canCreateDocument()
                                  ? 'Nace con esta etiqueta'
                                  : 'Se etiqueta al publicarlo'
                              }
                              onClick={page.newDocument}
                            />
                          </CardGrid>
                        </Match>
                        <Match when={shown() === 'decks'}>
                          <CardGrid>
                            <For each={page.decks()}>
                              {(deck) => (
                                <DeckCard
                                  deck={deck}
                                  isAdmin={page.isAdmin()}
                                  onChange={page.refetchDecks}
                                />
                              )}
                            </For>
                            <Show
                              when={page.canCreateDeck()}
                              fallback={
                                <Show when={page.decks().length === 0}>
                                  <GridMessage>
                                    <EmptyState
                                      icon={PresentationIcon}
                                      title="Todavía no hay presentaciones con esta etiqueta"
                                    />
                                  </GridMessage>
                                </Show>
                              }
                            >
                              <AddCard
                                label="Nueva presentación"
                                hint="Con esta etiqueta"
                                onClick={page.newDeck}
                              />
                            </Show>
                          </CardGrid>
                        </Match>
                        <Match when={shown() === 'events'}>
                          <CardGrid>
                            <For each={page.events()}>
                              {(event) => <EventCard event={event} />}
                            </For>
                            <Show
                              when={page.isAdmin()}
                              fallback={
                                <Show when={page.events().length === 0}>
                                  <GridMessage>
                                    <EmptyState
                                      icon={CalendarIcon}
                                      title="No tienes eventos con esta etiqueta"
                                    />
                                  </GridMessage>
                                </Show>
                              }
                            >
                              <AddCard
                                label="Nuevo evento"
                                hint="Con esta etiqueta"
                                onClick={() => void page.newEvent()}
                              />
                            </Show>
                          </CardGrid>
                        </Match>
                        <Match when={shown() === 'tasks'}>
                          {/* La misma lista que la de Tareas de la home (filtros, columnas, menú de cada tarea), con esta etiqueta fija. */}
                          <TasksTab
                            scope="team"
                            labelId={props.id}
                            canPrioritize={page.canPrioritize()}
                          />
                        </Match>
                      </Switch>
                    )}
                  </TabContent>
                </div>
              </>
            )}
          </Match>
        </Switch>
      </main>
    </>
  );
}
