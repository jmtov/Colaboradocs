import { formatRelativeTime } from '@colaboradocs/review-ui';
import ChevronRightIcon from 'lucide-solid/icons/chevron-right';
import { Show } from 'solid-js';
import { usePersonAvatar } from '@/person/person.hooks';
import type { Notice } from '../../notifications.utils';
import styles from './NotificationItem.module.css';

type Props = {
  notice: Notice;
  onOpen: () => void;
};

/** Un aviso: de qué tipo es, sobre qué, quién y qué dijo. */
export default function NotificationItem(props: Props) {
  const avatar = usePersonAvatar();
  const unread = () => props.notice.unread;

  return (
    <button type="button" class={styles.item} onClick={() => props.onOpen()}>
      <span class={styles.texts}>
        <span class={styles.meta}>
          <Show when={unread() > 0}>
            <span class={styles.dot} aria-hidden="true" />
          </Show>
          <span>{props.notice.kind}</span>
          <Show when={unread() > 1}>
            <span>{unread()} sin leer</span>
          </Show>
          <span class={styles.time}>
            {formatRelativeTime(props.notice.at, Date.now())}
          </span>
        </span>
        <span class={styles.title}>{props.notice.title}</span>
        <span class={styles.author}>
          {avatar(
            props.notice.authorId,
            props.notice.authorName,
            props.notice.authorAvatarAt,
            'xs',
          )()}
          {props.notice.authorName}
        </span>
        <span class={styles.text}>{props.notice.text}</span>
      </span>
      <ChevronRightIcon class={styles.chevron} aria-hidden="true" />
    </button>
  );
}
