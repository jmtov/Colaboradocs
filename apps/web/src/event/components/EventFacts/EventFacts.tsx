import type { Invite, Label } from '@colaboradocs/review-core';
import CalendarIcon from 'lucide-solid/icons/calendar';
import MapPinIcon from 'lucide-solid/icons/map-pin';
import TagIcon from 'lucide-solid/icons/tag';
import VideoIcon from 'lucide-solid/icons/video';
import { Show } from 'solid-js';
import styles from './EventFacts.module.css';

/** Los datos del evento, uno por línea y con su ícono. Lo que no tiene, no sale. */
export default function EventFacts(props: {
  event: Omit<Invite, 'name' | 'description'> & { labels?: Label[] };
}) {
  return (
    <ul class={styles.facts}>
      <li class={styles.fact}>
        <CalendarIcon class={styles.icon} />
        <span>
          {[props.event.date, props.event.time].filter(Boolean).join(' · ')}
        </span>
      </li>
      <Show when={props.event.place}>
        <li class={styles.fact}>
          <MapPinIcon class={styles.icon} />
          <span>{props.event.place}</span>
        </li>
      </Show>
      <Show when={props.event.link}>
        <li class={styles.fact}>
          <VideoIcon class={styles.icon} />
          <a href={props.event.link} target="_blank" rel="noopener noreferrer">
            {props.event.link}
          </a>
        </li>
      </Show>
      <Show when={props.event.labels?.length}>
        <li class={styles.fact}>
          <TagIcon class={styles.icon} />
          <span>
            {props.event.labels?.map((label) => label.name).join(', ')}
          </span>
        </li>
      </Show>
    </ul>
  );
}
