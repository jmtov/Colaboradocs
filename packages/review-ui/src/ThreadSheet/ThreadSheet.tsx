import { EmptyState, SectionTitle } from '@enrique/ui';
import MessageSquareIcon from 'lucide-solid/icons/message-square';
import { createSignal, Show } from 'solid-js';
import BottomSheet from '../BottomSheet/BottomSheet';
import CollapseToggle from '../comments/CollapseToggle/CollapseToggle';
import CommentComposer from '../comments/CommentComposer/CommentComposer';
import ForById from '../comments/ForById/ForById';
import type { SheetLayerProps } from '../overlay/overlay.types';
import ThreadView from './components/ThreadView/ThreadView';
import { useThreadSheet } from './ThreadSheet.hooks';
import styles from './ThreadSheet.module.css';

type Props = SheetLayerProps & {
  blockId: string;
  /** Texto completo del bloque; se muestra recortado y se guarda como extracto. */
  blockText: string;
};

export default function ThreadSheet(props: Props) {
  const [showResolved, setShowResolved] = createSignal(false);
  const sheet = useThreadSheet({
    blockId: () => props.blockId,
    blockText: () => props.blockText,
  });

  return (
    <BottomSheet
      open={props.open}
      title="Sobre este párrafo"
      compact
      onClose={props.onClose}
    >
      <blockquote class={styles.paragraph}>{sheet.text()}</blockquote>
      <hr class={styles.divider} />
      <SectionTitle as="h3">
        Comentarios
        <Show when={sheet.count() > 0}> ({sheet.count()})</Show>
      </SectionTitle>
      <Show
        when={sheet.threads().length > 0}
        fallback={
          <EmptyState
            compact
            icon={MessageSquareIcon}
            title="Todavía no hay comentarios aquí"
          />
        }
      >
        <Show when={sheet.open().length > 0}>
          <div class={styles.list}>
            <ForById each={sheet.open()} id={(thread) => thread.root.id}>
              {(thread) => (
                <ThreadView thread={thread()} excerpt={sheet.excerpt()} />
              )}
            </ForById>
          </div>
        </Show>
        <Show when={sheet.resolved().length > 0}>
          <div class={styles.resolved}>
            <SectionTitle as="h3">
              <CollapseToggle
                open={showResolved()}
                onToggle={() => setShowResolved((value) => !value)}
                title
              >
                Comentarios resueltos ({sheet.resolved().length})
              </CollapseToggle>
            </SectionTitle>
            <Show when={showResolved()}>
              <div class={styles.list}>
                <ForById
                  each={sheet.resolved()}
                  id={(thread) => thread.root.id}
                >
                  {(thread) => (
                    <ThreadView thread={thread()} excerpt={sheet.excerpt()} />
                  )}
                </ForById>
              </div>
            </Show>
          </div>
        </Show>
      </Show>
      <SectionTitle as="h3">
        <Show when={sheet.threads().length > 0} fallback="Primer comentario">
          Nuevo comentario
        </Show>
      </SectionTitle>
      <CommentComposer
        placeholder="Escribe un comentario sobre este párrafo"
        submitLabel="Comentar"
        people={sheet.people()}
        onSubmit={sheet.submitComment}
      />
    </BottomSheet>
  );
}
