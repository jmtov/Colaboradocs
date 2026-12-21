import type { EventListItem } from '@colaboradocs/review-core';
import { eventPath } from '@/shared/router/router';
import Card from '../Card/Card';

/** La tarjeta de un evento: la de la home y la de la página de una etiqueta. */
export default function EventCard(props: { event: EventListItem }) {
  return (
    <Card
      href={eventPath(props.event.id)}
      meta={[props.event.date, props.event.time].filter(Boolean).join(' · ')}
      title={props.event.name}
      description={props.event.place || 'Virtual'}
      labels={props.event.labels}
      footer={
        <span>
          {props.event.attended} de {props.event.invited} asistieron
        </span>
      }
    />
  );
}
