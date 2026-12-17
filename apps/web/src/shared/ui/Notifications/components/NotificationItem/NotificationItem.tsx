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

/** Un aviso: quién hizo qué, sobre qué texto, qué dijo y dónde. */
export default function NotificationItem(props: Props) {
  const avatar = usePersonAvatar();
  const unread = () => props.notice.unread;

  return (
    <button type="button" class={styles.item} onClick={() => props.onOpen()}>
      <span class={styles.texts}>
        <span class={styles.header}>
          <Show when={unread() > 0}>
            <span class={styles.dot} aria-hidden="true" />
          </Show>
          {avatar(
            props.notice.authorId,
            props.notice.authorName,
            props.notice.authorAvatarAt,
            'xs',
          )()}
          <span class={styles.who}>
            <strong class={styles.name}>{props.notice.authorName}</strong>{' '}
            {props.notice.action}
            <Show when={unread() > 1}> · {unread()} sin leer</Show>
          </span>
          <span class={styles.time}>
            {formatRelativeTime(props.notice.at, Date.now())}
          </span>
        </span>
        <Show when={props.notice.quote}>
          <span class={styles.quote}>{props.notice.quote}</span>
        </Show>
        <Show when={props.notice.text}>
          <span class={styles.text}>{props.notice.text}</span>
        </Show>
        <Show when={props.notice.context}>
          <span class={styles.context}>{props.notice.context}</span>
        </Show>
      </span>
      <ChevronRightIcon class={styles.chevron} aria-hidden="true" />
    </button>
  );
}
