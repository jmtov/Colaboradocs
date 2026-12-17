import { CommentSection } from '@colaboradocs/review-ui';
import { Show } from 'solid-js';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import { useTaskComments } from './TaskComments.hooks';
import styles from './TaskComments.module.css';

type Props = { taskId: string };

/** Los comentarios de una tarea; los ve y los escribe cualquier persona. */
export default function TaskComments(props: Props) {
  const list = useTaskComments(() => props.taskId);

  return (
    <section class={styles.section} aria-label="Comentarios de la tarea">
      {/* Sin la lista se avisa, y lo que se escribió sin conexión se ve igual debajo. */}
      <Show when={list.failed()}>
        <LoadFailure compact subject="los comentarios" onRetry={list.retry} />
      </Show>
      <Show when={list.error()}>
        {(message) => <p class={styles.error}>{message()}</p>}
      </Show>
      <CommentSection
        threads={list.threads()}
        source={list.source}
        incomplete={list.incomplete()}
        placeholder="Escribe un comentario"
      />
    </section>
  );
}
