import {
  MAX_TASK_COMMENT_LENGTH,
  type TaskComment,
} from '@colaboradocs/review-core';
import {
  CommentComposer,
  CommentItem,
  CommentText,
  ForById,
  formatCommentTime,
  useOverlay,
  useReview,
} from '@colaboradocs/review-ui';
import { Avatar, SectionTitle } from '@enrique/ui';
import { Show } from 'solid-js';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import PersonSheet from '@/task/components/PersonSheet/PersonSheet';
import { useTaskComments } from './TaskComments.hooks';
import styles from './TaskComments.module.css';

type Props = { taskId: string };

/** Los comentarios de una tarea y la caja para escribir uno; lo ve y lo escribe cualquier persona. */
export default function TaskComments(props: Props) {
  const list = useTaskComments(() => props.taskId);
  const review = useReview();
  const overlay = useOverlay();

  /** La tarjeta de quien comentó (nombre y municipio). */
  function openAuthor(comment: TaskComment) {
    void overlay.sheet(PersonSheet, {
      person: {
        id: comment.authorId,
        name: comment.authorName,
        municipality: comment.authorMunicipality,
        avatarAt: comment.authorAvatarAt,
      },
    });
  }

  const when = (comment: TaskComment) =>
    [
      formatCommentTime(comment.createdAt),
      comment.editedAt ? 'editado' : '',
      list.isPending(comment) ? 'pendiente de enviar' : '',
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <section class={styles.section} aria-label="Comentarios de la tarea">
      <SectionTitle as="h3">
        Comentarios
        <Show when={!list.failed() && list.comments()}>
          {(items) => <> ({items().length})</>}
        </Show>
      </SectionTitle>
      {/* Sin la lista se avisa, y lo que se escribió sin conexión se ve igual debajo. */}
      <Show when={list.failed()}>
        <LoadFailure compact subject="los comentarios" onRetry={list.retry} />
      </Show>

      <Show when={(list.comments() ?? []).length > 0}>
        <ul class={styles.list}>
          <ForById each={list.comments() ?? []} id={(comment) => comment.id}>
            {(comment) => (
              <li>
                <CommentItem
                  authorName={comment().authorName}
                  avatar={
                    <Avatar
                      name={comment().authorName}
                      src={review.peopleAvatars.urlFor(
                        comment().authorId,
                        comment().authorAvatarAt,
                      )}
                      size="xs"
                    />
                  }
                  onAuthor={() => openAuthor(comment())}
                  when={when(comment())}
                  onEdit={
                    list.canEdit(comment())
                      ? () => list.startEdit(comment())
                      : undefined
                  }
                  onDelete={
                    list.canRemove(comment())
                      ? () => void list.remove(comment())
                      : undefined
                  }
                >
                  <Show
                    when={list.editingId() === comment().id}
                    fallback={
                      <CommentText
                        text={comment().text}
                        people={list.people()}
                      />
                    }
                  >
                    <CommentComposer
                      placeholder="Editar el comentario"
                      submitLabel="Guardar"
                      initialValue={comment().text}
                      maxLength={MAX_TASK_COMMENT_LENGTH}
                      people={list.people()}
                      onSubmit={list.saveEdit}
                      onCancel={list.cancelEdit}
                    />
                  </Show>
                </CommentItem>
              </li>
            )}
          </ForById>
        </ul>
      </Show>
      <Show when={list.error()}>
        {(message) => <p class={styles.error}>{message()}</p>}
      </Show>
      <CommentComposer
        placeholder="Escribe un comentario"
        label="Nuevo comentario"
        submitLabel="Comentar"
        maxLength={MAX_TASK_COMMENT_LENGTH}
        people={list.people()}
        onSubmit={list.send}
      />
    </section>
  );
}
