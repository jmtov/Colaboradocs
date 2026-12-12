import { useReview } from '@colaboradocs/review-ui';
import CloudOffIcon from 'lucide-solid/icons/cloud-off';
import { Show } from 'solid-js';
import { noticeHidden } from './OfflineNotice.hooks';
import styles from './OfflineNotice.module.css';

type Props = {
  /** Cuándo se guardó la copia que se está mostrando; null si todo viene del servidor. Por omisión, la del store. */
  savedAt?: () => number | null;
};

const formatter = new Intl.DateTimeFormat('es', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Avisa que lo que se ve es una copia guardada en este dispositivo, y de cuándo es. */
export default function OfflineNotice(props: Props) {
  const review = useReview();
  const savedAt = () => (props.savedAt ?? review.copySavedAt)();

  return (
    <Show when={noticeHidden() ? null : savedAt()}>
      {(at) => (
        <div class={styles.notice} role="status">
          <CloudOffIcon class={styles.icon} aria-hidden="true" />
          <span>
            Sin conexión, mostrando la copia del {formatter.format(at())}
          </span>
        </div>
      )}
    </Show>
  );
}
