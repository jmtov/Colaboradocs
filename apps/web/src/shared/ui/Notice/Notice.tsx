import { useReview } from '@colaboradocs/review-ui';
import { Show } from 'solid-js';
import styles from './Notice.module.css';

/** El aviso breve de arriba (`review.flash`): algo salió mal o hay algo que decir. En un documento lo muestra su propia capa de revisión. */
export default function Notice() {
  const review = useReview();

  return (
    <Show when={review.notice()}>
      {(message) => (
        <p class={styles.notice} role="alert">
          {message()}
        </p>
      )}
    </Show>
  );
}
