import { useReview } from '@colaboradocs/review-ui';
import { createMemo, createResource } from 'solid-js';
import { buildCallUrl } from './CallSheet.utils';

/** La sala del documento. La hoja se monta al abrirse, así que se pide al montarse. */
export function useCallSheet(options: { documentId: () => string }) {
  const review = useReview();
  const [room] = createResource(
    () => options.documentId(),
    (id) => review.fetchCall(id),
  );
  const name = () =>
    (review.snapshot()?.me ?? review.session()?.reviewer)?.name ?? '';
  const url = createMemo(() => {
    const found = room();
    return found ? buildCallUrl(found.url, name()) : null;
  });
  return { room, url };
}
