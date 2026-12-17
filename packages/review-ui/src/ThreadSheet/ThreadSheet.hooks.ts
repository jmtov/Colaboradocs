import { excerptOf, groupThreads } from '@colaboradocs/review-core';
import { createEffect, createMemo, untrack } from 'solid-js';
import { useReview } from '../ReviewProvider/review.context';

type ThreadSheetOptions = {
  blockId: () => string;
  blockText: () => string;
};

export function useThreadSheet(options: ThreadSheetOptions) {
  const review = useReview();
  const threads = createMemo(
    () =>
      groupThreads(review.snapshot()?.comments ?? []).get(options.blockId()) ??
      [],
  );
  const excerpt = () => excerptOf(options.blockText());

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
      blockId: options.blockId(),
      parentId: null,
      text,
      blockExcerpt: excerpt(),
    });
  }

  const people = () => Object.values(review.snapshot()?.reviewers ?? {});

  return { threads, excerpt, submitComment, people };
}
