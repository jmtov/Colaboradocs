import {
  MAX_TASK_COMMENT_LENGTH,
  type TaskComment,
} from '@colaboradocs/review-core';
import {
  ActionMenu,
  Button,
  useOverlay,
  useReview,
} from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import SendIcon from 'lucide-solid/icons/send';
import TrashIcon from 'lucide-solid/icons/trash';
import CloseIcon from 'lucide-solid/icons/x';
import { For, Show } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import SectionTitle from '@/shared/ui/SectionTitle/SectionTitle';
import TextButton from '@/shared/ui/TextButton/TextButton';
import PersonSheet from '@/task/components/PersonSheet/PersonSheet';
import { useTaskComments } from './TaskComments.hooks';
import styles from './TaskComments.module.css';

type Props = { taskId: string };

/** Una fecha corta: «11 dic, 07:30». */
function when(comment: TaskComment): string {
  return new Date(comment.createdAt).toLocaleString('es', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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

  return (
    <section class={styles.section} aria-label="Comentarios de la tarea">
      <SectionTitle as="h3">
        Comentarios
        <Show when={list.comments()}>
          {(items) => <> ({items().length})</>}
        </Show>
      </SectionTitle>
      <Show
        when={!list.failed()}
        fallback={
          <LoadFailure compact subject="los comentarios" onRetry={list.retry} />
        }
      >
        <Show when={(list.comments() ?? []).length > 0}>
          <ul class={styles.list}>
            <For each={list.comments()}>
              {(comment) => (
                <li class={styles.comment}>
                  <div class={styles.head}>
                    <span class={styles.author}>
                      <Avatar
                        name={comment.authorName}
                        src={review.peopleAvatars.urlFor(
                          comment.authorId,
                          comment.authorAvatarAt,
                        )}
                        size="xs"
                      />
                      <TextButton resting onClick={() => openAuthor(comment)}>
                        {comment.authorName}
                      </TextButton>
                      <span class={styles.date}>
                        {when(comment)}
                        <Show when={comment.editedAt}> · editado</Show>
                        <Show when={list.isPending(comment)}>
                          {' '}
                          · pendiente de enviar
                        </Show>
                      </span>
                    </span>
                    <Show
                      when={list.canEdit(comment) || list.canRemove(comment)}
                    >
                      <ActionMenu
                        label="Opciones del comentario"
                        size="xs"
                        items={[
                          ...(list.canEdit(comment)
                            ? [
                                {
                                  label: 'Editar',
                                  icon: PencilIcon,
                                  onSelect: () => list.startEdit(comment),
                                },
                              ]
                            : []),
                          ...(list.canRemove(comment)
                            ? [
                                {
                                  label: 'Eliminar',
                                  icon: TrashIcon,
                                  danger: true,
                                  onSelect: () => void list.remove(comment),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </Show>
                  </div>
                  <Show
                    when={list.editingId() === comment.id}
                    fallback={<p class={styles.text}>{comment.text}</p>}
                  >
                    <div class={styles.compose}>
                      <textarea
                        class={styles.field}
                        value={list.draft()}
                        maxLength={MAX_TASK_COMMENT_LENGTH}
                        aria-label="Editar el comentario"
                        onInput={(event) =>
                          list.setDraft(event.currentTarget.value)
                        }
                      />
                      <div class={styles.actions}>
                        <Button icon={CloseIcon} onClick={list.cancelEdit}>
                          Cancelar
                        </Button>
                        <Button
                          icon={CheckIcon}
                          variant="primary"
                          onClick={() => void list.saveEdit()}
                        >
                          Guardar
                        </Button>
                      </div>
                    </div>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Show>
      <Show when={list.error()}>
        {(message) => <p class={styles.error}>{message()}</p>}
      </Show>
      <div class={styles.compose}>
        <textarea
          class={styles.field}
          value={list.text()}
          maxLength={MAX_TASK_COMMENT_LENGTH}
          placeholder="Escribe un comentario"
          aria-label="Nuevo comentario"
          onInput={(event) => list.setText(event.currentTarget.value)}
        />
        <div class={styles.actions}>
          <Button
            icon={SendIcon}
            variant="primary"
            onClick={() => void list.send()}
          >
            Comentar
          </Button>
        </div>
      </div>
    </section>
  );
}
