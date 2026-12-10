import { createContext, useContext } from 'solid-js';
import type { ReviewStore } from '../store/createReviewStore';

export const ReviewContext = createContext<ReviewStore>();

export function useReview(): ReviewStore {
  const store = useContext(ReviewContext);
  if (!store) throw new Error('useReview necesita un <ReviewProvider>.');
  return store;
}

/** Lo mismo, pero sin lanzar cuando no hay proveedor (lo que se dibuja también fuera de una sesión). */
export function useOptionalReview(): ReviewStore | undefined {
  return useContext(ReviewContext);
}
