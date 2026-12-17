import type { Thread, ThreadComment } from '@colaboradocs/review-core';
import { EmptyState, SectionTitle } from '@enrique/ui';
import MessageSquareIcon from 'lucide-solid/icons/message-square';
import { createSignal, Show } from 'solid-js';
import CollapseToggle from '../CollapseToggle/CollapseToggle';
import CommentComposer from '../CommentComposer/CommentComposer';
import CommentThread from '../CommentThread/CommentThread';
import type { CommentSource } from '../comments.types';
import ForById from '../ForById/ForById';
import styles from './CommentSection.module.css';

type Props = {
  threads: Thread<ThreadComment>[];
  source: CommentSource;
  /** El texto de la caja vacía: «Escribe un comentario sobre este párrafo». */
  placeholder: string;
  /** La lista todavía no llegó (cargando o falló): no se cuenta ni se dice que no hay ninguno. */
  incomplete?: boolean;
};

/** Los comentarios de algo (un bloque, una tarea): hilos, resueltos y la caja para escribir. */
export default function CommentSection(props: Props) {
  const [showResolved, setShowResolved] = createSignal(false);
  const open = () => props.threads.filter((thread) => !thread.root.resolved);
  const resolved = () => props.threads.filter((thread) => thread.root.resolved);
  /** Los comentarios a la vista: sin los eliminados ni los de hilos resueltos. */
  const count = () =>
    open()
      .flatMap((thread) => [thread.root, ...thread.replies])
      .filter((comment) => comment.text !== null).length;

  const list = (threads: () => Thread<ThreadComment>[]) => (
    <div class={styles.list}>
      <ForById each={threads()} id={(thread) => thread.root.id}>
        {(thread) => <CommentThread thread={thread()} source={props.source} />}
      </ForById>
    </div>
  );

  return (
    <div class={styles.section}>
      <SectionTitle as="h3">
        Comentarios
        <Show when={!props.incomplete && count() > 0}> ({count()})</Show>
      </SectionTitle>
      <Show
        when={props.threads.length > 0}
        fallback={
          <Show when={!props.incomplete}>
            <EmptyState
              compact
              icon={MessageSquareIcon}
              title="Todavía no hay comentarios aquí"
            />
          </Show>
        }
      >
        <Show when={open().length > 0}>{list(open)}</Show>
        <Show when={resolved().length > 0}>
          <div class={styles.resolved}>
            <SectionTitle as="h3">
              <CollapseToggle
                open={showResolved()}
                onToggle={() => setShowResolved((value) => !value)}
                title
              >
                Comentarios resueltos ({resolved().length})
              </CollapseToggle>
            </SectionTitle>
            <Show when={showResolved()}>{list(resolved)}</Show>
          </div>
        </Show>
      </Show>
      <SectionTitle as="h3">
        <Show
          when={props.incomplete || props.threads.length > 0}
          fallback="Primer comentario"
        >
          Nuevo comentario
        </Show>
      </SectionTitle>
      <CommentComposer
        placeholder={props.placeholder}
        submitLabel="Comentar"
        people={props.source.people()}
        maxLength={props.source.maxLength}
        onSubmit={props.source.add}
      />
    </div>
  );
}
