import type {
  ReviewComment,
  ReviewerLabel,
  Thread,
} from '@colaboradocs/review-core';
import CircleCheckIcon from 'lucide-solid/icons/circle-check';
import ReplyIcon from 'lucide-solid/icons/reply';
import RotateCcwIcon from 'lucide-solid/icons/rotate-ccw';
import { createSignal, For, Show } from 'solid-js';
import Button from '../../../Button/Button';
import CommentComposer from '../../../comments/CommentComposer/CommentComposer';
import CommentItem from '../../../comments/CommentItem/CommentItem';
import CommentText from '../../../comments/CommentText/CommentText';
import { useOverlay } from '../../../overlay/useOverlay';
import { useReview } from '../../../ReviewProvider/review.context';
import { formatCommentTime } from '../../../time/time.utils';
import styles from './ThreadView.module.css';

type Props = {
  thread: Thread;
  /** Extracto del bloque, para guardarlo junto a cada respuesta. */
  excerpt: string;
};

export default function ThreadView(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const [replying, setReplying] = createSignal(false);

  const me = () => review.snapshot()?.me;
  const isMine = (comment: ReviewComment) => comment.authorId === me()?.id;
  const canModerate = (comment: ReviewComment) =>
    isMine(comment) || me()?.isAdmin === true;
  const root = () => props.thread.root;
  /** Escrito sin conexión y todavía en la cola: el servidor aún no lo conoce (su id es el de la entrada). */
  const isPending = (comment: ReviewComment) =>
    review.sync.waiting().some((entry) => entry.id === comment.id);

  async function sendReply(text: string) {
    const saved = await review.addComment({
      blockId: root().blockId,
      parentId: root().id,
      text,
      blockExcerpt: props.excerpt,
    });
    if (saved) setReplying(false);
    return saved;
  }

  const people = () => Object.values(review.snapshot()?.reviewers ?? {});

  /** La hoja de persona de la app; sin ella, no se toca. */
  function openPerson(id: string | null, person: ReviewerLabel) {
    const sheet = review.personSheet;
    if (!sheet) return;
    void overlay.sheet(sheet, {
      person: {
        id,
        name: person.name,
        municipality: person.municipality,
        avatarAt: person.avatarAt ?? null,
      },
    });
  }

  const idOf = (name: string) =>
    Object.entries(review.snapshot()?.reviewers ?? {}).find(
      ([, person]) => person.name === name,
    )?.[0] ?? null;

  function renderComment(comment: ReviewComment, isReply: boolean) {
    const author = () => review.snapshot()?.reviewers[comment.authorId];
    const removable = () =>
      comment.text !== null && canModerate(comment) && !isPending(comment);
    return (
      <div classList={{ [styles.reply]: isReply }}>
        <CommentItem
          authorName={comment.authorName}
          avatar={review.personAvatar?.({
            id: comment.authorId,
            name: comment.authorName,
            avatarAt: author()?.avatarAt ?? null,
          })}
          onAuthor={
            review.personSheet &&
            (() =>
              openPerson(comment.authorId, {
                name: comment.authorName,
                municipality: comment.authorMunicipality,
                avatarAt: author()?.avatarAt,
              }))
          }
          when={
            isPending(comment)
              ? 'pendiente de enviar'
              : formatCommentTime(comment.createdAt)
          }
          onDelete={
            removable()
              ? () => void review.deleteComment(comment.id)
              : undefined
          }
        >
          <Show
            when={comment.text}
            fallback={<p class={styles.deleted}>Comentario eliminado</p>}
          >
            {(text) => (
              <CommentText
                text={text()}
                people={people()}
                onPerson={
                  review.personSheet &&
                  ((person) => openPerson(idOf(person.name), person))
                }
              />
            )}
          </Show>
        </CommentItem>
      </div>
    );
  }

  return (
    <section
      class={styles.thread}
      classList={{ [styles.resolved]: root().resolved }}
    >
      <Show when={root().resolved}>
        <span class={styles.badge}>Resuelto</span>
      </Show>
      {renderComment(root(), false)}
      <For each={props.thread.replies}>
        {(reply) => renderComment(reply, true)}
      </For>
      <Show when={!isPending(root())}>
        <Show
          when={replying()}
          fallback={
            <div class={styles.actions}>
              <Button
                icon={ReplyIcon}
                size="sm"
                onClick={() => setReplying(true)}
              >
                Responder
              </Button>
              <Show when={canModerate(root())}>
                <Button
                  icon={root().resolved ? RotateCcwIcon : CircleCheckIcon}
                  size="sm"
                  onClick={() =>
                    review.setResolved(root().id, !root().resolved)
                  }
                >
                  {root().resolved ? 'Reabrir' : 'Marcar resuelto'}
                </Button>
              </Show>
            </div>
          }
        >
          <CommentComposer
            placeholder="Escribe tu respuesta"
            submitLabel="Responder"
            people={people()}
            onSubmit={sendReply}
            onCancel={() => setReplying(false)}
          />
        </Show>
      </Show>
    </section>
  );
}
