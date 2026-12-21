import { type EventListItem, matchesQuery } from '@colaboradocs/review-core';
import { EmptyState, useOverlay } from '@enrique/ui';
import CalendarIcon from 'lucide-solid/icons/calendar-check';
import { createSignal, For, Show } from 'solid-js';
import EventFormSheet from '@/event/components/EventFormSheet/EventFormSheet';
import { eventPath, navigate } from '@/shared/router/router';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import AddCard from '../AddCard/AddCard';
import Card from '../Card/Card';
import CardGrid from '../CardGrid/CardGrid';
import GridMessage from '../GridMessage/GridMessage';
import styles from './EventsTab.module.css';

type Props = {
  events: EventListItem[];
  isAdmin: boolean;
};

/** El tab de eventos: las tarjetas con invitados y asistentes; los admins crean uno nuevo. */
export default function EventsTab(props: Props) {
  const overlay = useOverlay();

  const [query, setQuery] = createSignal('');
  const visible = () =>
    props.events.filter((event) =>
      matchesQuery(query(), [
        event.name,
        event.place,
        ...event.labels.map((label) => label.name),
      ]),
    );

  async function create() {
    const id = await overlay.sheet(EventFormSheet, {});
    if (id) navigate(eventPath(id));
  }

  return (
    <section class={styles.section}>
      <ListFilter
        summary={
          visible().length === props.events.length
            ? null
            : `${visible().length} de ${props.events.length}`
        }
        placeholder="Buscar eventos"
        query={query()}
        onQuery={setQuery}
      />
      <CardGrid>
        <For each={visible()}>
          {(event) => (
            <Card
              href={eventPath(event.id)}
              meta={[event.date, event.time].filter(Boolean).join(' · ')}
              title={event.name}
              description={event.place || 'Virtual'}
              labels={event.labels}
              footer={
                <span>
                  {event.attended} de {event.invited} asistieron
                </span>
              }
            />
          )}
        </For>
        <Show when={props.events.length === 0 && !props.isAdmin}>
          <GridMessage>
            <EmptyState icon={CalendarIcon} title="No tienes eventos" />
          </GridMessage>
        </Show>
        <Show when={props.isAdmin}>
          <AddCard
            label="Nuevo evento"
            hint="Reunión y asistentes"
            onClick={() => void create()}
          />
        </Show>
      </CardGrid>
    </section>
  );
}
