import { excerptOf, groupThreads } from '@colaboradocs/review-core';
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from 'solid-js';
import { blockTextOf } from '../BlockLayer/blockText.utils';
import type { CommentSource } from '../comments/comments.types';
import { useReview } from '../ReviewProvider/review.context';

type ThreadSheetOptions = {
  blockId: () => string;
  blockText: () => string;
};

export function useThreadSheet(options: ThreadSheetOptions) {
  const review = useReview();
  /** Si el bloque cambió de texto con la hoja abierta (o antes), sus comentarios están en otro id. */
  const blockId = () => review.currentBlockId(options.blockId());

  const threads = createMemo(
    () => groupThreads(review.snapshot()?.comments ?? []).get(blockId()) ?? [],
  );
  // Al mudarse, la cita sale del bloque nuevo, que puede tardar en pintarse (el contenido se pide
  // aparte). Mientras, vale el extracto guardado con el comentario.
  const [painted, setPainted] = createSignal<{ id: string; text: string }>();
  createEffect(() => {
    const id = blockId();
    if (id === options.blockId()) return;
    const read = () => {
      const block = document.querySelector<HTMLElement>(
        `[data-block-id="${CSS.escape(id)}"]`,
      );
      if (block) setPainted({ id, text: blockTextOf(block) });
      return block !== null;
    };
    if (read()) return;
    const observer = new MutationObserver(() => {
      if (read()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    onCleanup(() => observer.disconnect());
  });

  const text = () => {
    if (blockId() === options.blockId()) return options.blockText();
    const block = painted();
    if (block?.id === blockId()) return block.text;
    return threads()[0]?.root.blockExcerpt || options.blockText();
  };
  const excerpt = () => excerptOf(text());

  // Con la hoja abierta, lo que se ve queda leído (también lo que llegue mientras tanto).
  createEffect(() => {
    const shown = new Set(threads().map((thread) => thread.root.id));
    const pending = review.notifications.data()?.threads ?? [];
    untrack(() => {
      for (const item of pending) {
        if (item.unread > 0 && shown.has(item.rootId)) {
          void review.notifications.markRead(item);
        }
      }
    });
  });

  const add = (value: string, parentId: string | null) =>
    review.addComment({
      blockId: blockId(),
      parentId,
      text: value,
      blockExcerpt: excerpt(),
    });

  const source: CommentSource = {
    me: () => review.snapshot()?.me,
    people: () => Object.values(review.snapshot()?.reviewers ?? {}),
    avatarAt: (comment) =>
      review.snapshot()?.reviewers[comment.authorId]?.avatarAt ?? null,
    isPending: (id) => review.sync.waiting().some((entry) => entry.id === id),
    add: (value) => add(value, null),
    reply: (root, value) => add(value, root.id),
    edit: (id, value) => review.editComment(id, value),
    remove: (id) => review.deleteComment(id),
    setResolved: (id, resolved) => review.setResolved(id, resolved),
  };

  return { text, threads, source };
}
