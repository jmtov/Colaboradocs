import type {
  ReviewerLabel,
  Thread,
  ThreadComment,
} from '@colaboradocs/review-core';
import CircleCheckIcon from 'lucide-solid/icons/circle-check';
import ReplyIcon from 'lucide-solid/icons/reply';
import { createSignal, Show } from 'solid-js';
import Button from '../../Button/Button';
import { useOverlay } from '../../overlay/useOverlay';
import { useReview } from '../../ReviewProvider/review.context';
import { formatCommentTime } from '../../time/time.utils';
import CollapseToggle from '../CollapseToggle/CollapseToggle';
import CommentComposer from '../CommentComposer/CommentComposer';
import CommentItem from '../CommentItem/CommentItem';
import CommentText from '../CommentText/CommentText';
import type { CommentSource } from '../comments.types';
import ForById from '../ForById/ForById';
import styles from './CommentThread.module.css';

type Props = {
  thread: Thread<ThreadComment>;
  source: CommentSource;
};

export default function CommentThread(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const [replying, setReplying] = createSignal(false);
  const [collapsed, setCollapsed] = createSignal(false);
  const [editingId, setEditingId] = createSignal<string | null>(null);

  const isMine = (comment: ThreadComment) =>
    comment.authorId === props.source.me()?.id;
  const canModerate = (comment: ThreadComment) =>
    isMine(comment) || props.source.me()?.isAdmin === true;
  const root = () => props.thread.root;
  const isPending = (comment: ThreadComment) =>
    props.source.isPending(comment.id);

  async function sendReply(text: string) {
    const saved = await props.source.reply(root(), text);
    if (saved) {
      setReplying(false);
      setCollapsed(false);
    }
    return saved;
  }

  const people = () => props.source.people();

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

  async function saveEdit(id: string, text: string) {
    const saved = await props.source.edit(id, text);
    if (saved) setEditingId(null);
    return saved;
  }

  const hasReplies = () => props.thread.replies.length > 0;
  const repliesLabel = () => {
    const count = props.thread.replies.length;
    return count === 1 ? '1 respuesta' : `${count} respuestas`;
  };

  const replyButton = () => (
    <Show when={!replying() && !isPending(root())}>
      <Button icon={ReplyIcon} size="sm" onClick={() => setReplying(true)}>
        Responder en el hilo
      </Button>
    </Show>
  );

  /** `comment` es una función: los datos cambian con cada sondeo y la fila no se vuelve a crear. */
  const resolvedLabel = (comment: ThreadComment) =>
    [
      comment.resolvedByName
        ? `Resuelto por ${comment.resolvedByName}`
        : 'Resuelto',
      comment.resolvedAt ? formatCommentTime(comment.resolvedAt) : '',
    ]
      .filter(Boolean)
      .join(' · ');

  function renderComment(comment: () => ThreadComment, isReply: boolean) {
    const avatarAt = () => props.source.avatarAt(comment());
    /** Sigue ahí y el servidor ya lo conoce: se puede tocar. */
    const live = () => comment().text !== null && !isPending(comment());
    const removable = () => live() && canModerate(comment());
    const resolvable = () =>
      !isReply && !isPending(comment()) && canModerate(comment());
    return (
      <div>
        <CommentItem
          resolved={comment().resolved}
          authorName={comment().authorName}
          avatar={review.personAvatar?.({
            id: comment().authorId,
            name: comment().authorName,
            avatarAt: avatarAt(),
          })}
          onAuthor={
            review.personSheet &&
            (() =>
              openPerson(comment().authorId, {
                name: comment().authorName,
                municipality: comment().authorMunicipality,
                avatarAt: avatarAt(),
              }))
          }
          when={
            isPending(comment())
              ? 'pendiente de enviar'
              : [
                  formatCommentTime(comment().createdAt),
                  comment().editedAt ? 'editado' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
          }
          onReply={
            // Con las respuestas a la vista, se responde desde el final del hilo.
            !isReply && !isPending(comment()) && (!hasReplies() || collapsed())
              ? () => setReplying(true)
              : undefined
          }
          onEdit={
            live() && isMine(comment())
              ? () => setEditingId(comment().id)
              : undefined
          }
          onResolve={
            resolvable()
              ? () =>
                  void props.source.setResolved(
                    comment().id,
                    !comment().resolved,
                  )
              : undefined
          }
          footer={
            !isReply && comment().resolved ? (
              <>
                <CircleCheckIcon
                  class={styles.resolvedIcon}
                  aria-hidden="true"
                />
                {resolvedLabel(comment())}
              </>
            ) : undefined
          }
          onDelete={
            removable()
              ? () => void props.source.remove(comment().id)
              : undefined
          }
        >
          <Show
            when={editingId() === comment().id}
            fallback={
              <Show
                when={comment().text}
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
            }
          >
            <CommentComposer
              placeholder="Editar el comentario"
              submitLabel="Guardar"
              initialValue={comment().text ?? ''}
              people={people()}
              maxLength={props.source.maxLength}
              onSubmit={(text) => saveEdit(comment().id, text)}
              onCancel={() => setEditingId(null)}
            />
          </Show>
        </CommentItem>
      </div>
    );
  }

  return (
    <section class={styles.thread}>
      {renderComment(root, false)}
      {/* Lo que cuelga del comentario principal: cada fila, unida a él por la línea. */}
      <Show when={hasReplies() || replying()}>
        <div data-branches>
          <Show when={hasReplies()}>
            <div class={styles.branch}>
              <div class={`${styles.cell} ${styles.row}`}>
                <CollapseToggle
                  open={!collapsed()}
                  onToggle={() => setCollapsed((value) => !value)}
                >
                  {repliesLabel()}
                </CollapseToggle>
              </div>
            </div>
          </Show>
          <Show when={!collapsed()}>
            <ForById each={props.thread.replies} id={(reply) => reply.id}>
              {(reply) => (
                <div class={`${styles.branch} ${styles.reply}`}>
                  <div class={styles.cell}>{renderComment(reply, true)}</div>
                </div>
              )}
            </ForById>
          </Show>
          <Show when={replying()}>
            <div class={styles.branch}>
              <div class={`${styles.cell} ${styles.answer}`}>
                <CommentComposer
                  placeholder="Escribe tu respuesta"
                  submitLabel="Responder"
                  people={people()}
                  maxLength={props.source.maxLength}
                  onSubmit={sendReply}
                  onCancel={() => setReplying(false)}
                />
              </div>
            </div>
          </Show>
          <Show when={hasReplies() && !collapsed() && !replying()}>
            <div class={styles.branch}>
              <div class={`${styles.cell} ${styles.footer}`}>
                {replyButton()}
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </section>
  );
}
