import { useReview } from '@colaboradocs/review-ui';

/** Lo que el marco de la home necesita saber: si quien mira es admin y si hay conexión. */
export function useHomePage() {
  const review = useReview();

  const isAdmin = () =>
    (review.snapshot()?.me ?? review.session()?.reviewer)?.isAdmin === true;

  return {
    isAdmin,
    offline: () => review.status() === 'error',
  };
}
