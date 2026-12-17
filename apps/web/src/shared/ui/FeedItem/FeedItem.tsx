import { formatRelativeTime } from '@colaboradocs/review-ui';
import ChevronRightIcon from 'lucide-solid/icons/chevron-right';
import { Show } from 'solid-js';
import { usePersonAvatar } from '@/person/person.hooks';
import styles from './FeedItem.module.css';
import type { FeedEntry } from './FeedItem.types';

type Props = {
  entry: FeedEntry;
  onOpen: () => void;
};

/** La fila de una lista de actividad (notificaciones, hilos abiertos). */
export default function FeedItem(props: Props) {
  const avatar = usePersonAvatar();
  const unread = () => props.entry.unread ?? 0;

  return (
    <button type="button" class={styles.item} onClick={() => props.onOpen()}>
      <span class={styles.texts}>
        <Show when={props.entry.authorName}>
          {(name) => (
            <span class={styles.header}>
              <Show when={unread() > 0}>
                <span class={styles.dot} aria-hidden="true" />
              </Show>
              {avatar(
                props.entry.authorId,
                name(),
                props.entry.authorAvatarAt,
                'xs',
              )()}
              <span class={styles.who}>
                <strong class={styles.name}>{name()}</strong>{' '}
                {props.entry.action}
                <Show when={unread() > 1}> · {unread()} sin leer</Show>
              </span>
              <Show when={props.entry.at}>
                {(at) => (
                  <span class={styles.time}>
                    {formatRelativeTime(at(), Date.now())}
                  </span>
                )}
              </Show>
            </span>
          )}
        </Show>
        <Show when={props.entry.quote}>
          <span class={styles.quote}>{props.entry.quote}</span>
        </Show>
        <Show when={props.entry.text}>
          <span class={styles.text}>{props.entry.text}</span>
        </Show>
        <Show when={props.entry.context}>
          <span class={styles.context}>{props.entry.context}</span>
        </Show>
      </span>
      <ChevronRightIcon class={styles.chevron} aria-hidden="true" />
    </button>
  );
}
