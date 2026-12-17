import type { NotificationThread } from '@colaboradocs/review-core';
import { formatRelativeTime } from '@colaboradocs/review-ui';
import ChevronRightIcon from 'lucide-solid/icons/chevron-right';
import { Show } from 'solid-js';
import { usePersonAvatar } from '@/person/person.hooks';
import { kindLabel } from '../../notifications.utils';
import styles from './NotificationItem.module.css';

type Props = {
  thread: NotificationThread;
  onOpen: () => void;
};

/** Un aviso: de qué tipo es, sobre qué, quién y qué dijo. */
export default function NotificationItem(props: Props) {
  const avatar = usePersonAvatar();
  const unread = () => props.thread.unread;

  return (
    <button type="button" class={styles.item} onClick={() => props.onOpen()}>
      <span class={styles.texts}>
        <span class={styles.meta}>
          <Show when={unread() > 0}>
            <span class={styles.dot} aria-hidden="true" />
          </Show>
          <span>{kindLabel(props.thread.documentId)}</span>
          <Show when={unread() > 0}>
            <span>{unread()} sin leer</span>
          </Show>
          <span class={styles.time}>
            {formatRelativeTime(props.thread.lastAt, Date.now())}
          </span>
        </span>
        <span class={styles.title}>{props.thread.documentTitle}</span>
        <span class={styles.author}>
          {avatar(
            props.thread.lastAuthorId,
            props.thread.lastAuthor,
            props.thread.lastAuthorAvatarAt,
            'xs',
          )()}
          {props.thread.lastAuthor}
        </span>
        <span class={styles.text}>{props.thread.lastText}</span>
      </span>
      <ChevronRightIcon class={styles.chevron} aria-hidden="true" />
    </button>
  );
}
