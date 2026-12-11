import { Button } from '@colaboradocs/review-ui';
import FileTextIcon from 'lucide-solid/icons/file-text';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PresentationIcon from 'lucide-solid/icons/presentation';
import UsersIcon from 'lucide-solid/icons/users';
import { For, type JSX, Match, Show, Switch } from 'solid-js';
import CollapsibleSection from '@/document/DocumentPage/components/CollapsibleSection/CollapsibleSection';
import Hero from '@/document/DocumentPage/components/Hero/Hero';
import PeopleCards from '@/document/DocumentPage/components/PeopleCards/PeopleCards';
import LabelBadge from '@/label/components/LabelBadge/LabelBadge';
import { LABELS_PATH } from '@/shared/router/router';
import PageBar from '@/shared/ui/PageBar/PageBar';
import TaskRow from '@/task/components/TaskRow/TaskRow';
import CardGrid from '../HomePage/components/CardGrid/CardGrid';
import DeckCard from '../HomePage/components/DeckCard/DeckCard';
import DocumentCard from '../HomePage/components/DocumentCard/DocumentCard';
import { useLabelPage } from './LabelPage.hooks';
import styles from './LabelPage.module.css';

type Props = {
  id: string;
  /** Nombre del espacio, en el encabezado. */
  name: string;
};

/** Una sección plegable de lo que lleva la etiqueta, con su icono y cuántos son; arriba lleva un separador. */
function Section(props: {
  id: string;
  title: string;
  count: number;
  icon: typeof FileTextIcon;
  children: JSX.Element;
}) {
  return (
    <div class={styles.band}>
      <div class={styles.inner}>
        <CollapsibleSection
          id={props.id}
          title={props.title}
          note={`(${props.count})`}
          noteAlways
          icon={props.icon}
        >
          {props.children}
        </CollapsibleSection>
      </div>
    </div>
  );
}

/** La página de una etiqueta (un eje, un ciclo…): de qué trata, quién la cuida y lo que lleva. Las secciones vacías no se muestran. */
export default function LabelPage(props: Props) {
  const page = useLabelPage(() => props.id);
  const tasks = page.taskActions;

  return (
    <>
      <PageBar
        backLabel="Volver a las etiquetas"
        backHref={LABELS_PATH}
        name={props.name}
      />
      <main class={styles.page}>
        <Switch>
          <Match when={page.notFound()}>
            <div class={styles.inner}>
              <div>
                <p class={styles.denied}>Esta etiqueta ya no existe.</p>
              </div>
            </div>
          </Match>
          <Match when={page.failed()}>
            <div class={styles.inner}>
              <div>
                <p class={styles.denied}>No se pudo cargar la etiqueta.</p>
              </div>
            </div>
          </Match>
          <Match when={page.detail()}>
            {(label) => (
              <>
                <div class={styles.inner}>
                  <div class={styles.hero}>
                    <Hero
                      title={label().name}
                      version=""
                      eyebrow={page.groupName() ?? 'Etiqueta'}
                      lead={label().description ?? undefined}
                      compact
                      mark={
                        <LabelBadge
                          large
                          icon={label().icon}
                          color={label().color}
                        />
                      }
                    />
                    <Show when={page.canEdit()}>
                      <div class={styles.edit}>
                        <Button
                          icon={PencilIcon}
                          onClick={() => void page.edit()}
                        >
                          Editar
                        </Button>
                      </div>
                    </Show>
                  </div>
                  <div class={styles.people}>
                    <Show
                      when={page.people().length > 0}
                      fallback={<p class={styles.warning}>Sin responsable.</p>}
                    >
                      <PeopleCards
                        title="Personas"
                        defaultOpen
                        icon={UsersIcon}
                        class={styles.peopleSection}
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
                </div>

                <Show when={page.documents().length > 0}>
                  <Section
                    id="label-documents"
                    title="Documentos"
                    count={page.documents().length}
                    icon={FileTextIcon}
                  >
                    <CardGrid>
                      <For each={page.documents()}>
                        {(document) => (
                          <DocumentCard
                            document={document}
                            isAdmin={page.isAdmin()}
                          />
                        )}
                      </For>
                    </CardGrid>
                  </Section>
                </Show>

                <Show when={page.decks().length > 0}>
                  <Section
                    id="label-decks"
                    title="Presentaciones"
                    count={page.decks().length}
                    icon={PresentationIcon}
                  >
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
                    </CardGrid>
                  </Section>
                </Show>

                <Show when={page.tasks().length > 0}>
                  <Section
                    id="label-tasks"
                    title="Tareas"
                    count={page.tasks().length}
                    icon={ListChecksIcon}
                  >
                    <ul class={styles.list}>
                      <For each={page.tasks()}>
                        {(task) => (
                          <TaskRow
                            task={task}
                            today={tasks.today()}
                            assignee={task.assigneeName ?? 'Sin asignar'}
                            canToggle={tasks.canToggle(task)}
                            onOpen={() => tasks.open(task)}
                            assigneeAvatar={page.taskAvatar(task)}
                            onOpenAssignee={
                              task.assigneeId
                                ? () => tasks.openAssignee(task)
                                : undefined
                            }
                            onEdit={
                              tasks.canChange(task)
                                ? () => tasks.edit(task)
                                : undefined
                            }
                            onToggle={(done) => tasks.toggle(task, done)}
                            onSetStatus={
                              tasks.canToggle(task)
                                ? (status) => tasks.setStatus(task, status)
                                : undefined
                            }
                            onAssignMe={
                              tasks.canAssignMe(task)
                                ? () => tasks.assignMe(task)
                                : undefined
                            }
                            onReassign={
                              tasks.canReassign(task)
                                ? () => tasks.reassign(task)
                                : undefined
                            }
                            onDelete={
                              tasks.canRemove(task)
                                ? () => tasks.remove(task)
                                : undefined
                            }
                          />
                        )}
                      </For>
                    </ul>
                  </Section>
                </Show>
              </>
            )}
          </Match>
        </Switch>
      </main>
    </>
  );
}
