import { excerptOf, groupThreads } from '@colaboradocs/review-core';
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from 'solid-js';
import { blockTextOf } from '../BlockLayer/blockText.utils';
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

  function submitComment(text: string) {
    return review.addComment({
      blockId: blockId(),
      parentId: null,
      text,
      blockExcerpt: excerpt(),
    });
  }

  const people = () => Object.values(review.snapshot()?.reviewers ?? {});

  const open = () => threads().filter((thread) => !thread.root.resolved);
  const resolved = () => threads().filter((thread) => thread.root.resolved);

  /** Los comentarios a la vista: sin los eliminados ni los de hilos resueltos. */
  const count = () =>
    open()
      .flatMap((thread) => [thread.root, ...thread.replies])
      .filter((comment) => comment.text !== null).length;

  return {
    text,
    count,
    threads,
    open,
    resolved,
    excerpt,
    submitComment,
    people,
  };
}
