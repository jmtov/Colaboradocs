import { useReview } from '@colaboradocs/review-ui';
import type { PresenceSource, Present } from './presence.types';

/** La fuente real: lo que llega por el canal en vivo. */
function useLiveSource(): PresenceSource {
  const review = useReview();
  const online = () => review.presence()?.online ?? [];
  return {
    online,
    isOnline: (id) => online().some((person) => person.id === id),
    photoOf: (person) =>
      review.peopleAvatars.urlFor(person.id, person.avatarAt),
  };
}

/** Quién está conectado y dónde. Las vistas solo leen de aquí. */
export function usePresence() {
  const review = useReview();
  const source = useLiveSource();

  const titleOf = (id: string) =>
    review.documents()?.find((document) => document.id === id)?.title ?? null;

  const everyone = (): Present[] =>
    source.online().map((person) => ({
      id: person.id,
      name: person.name,
      photo: source.photoOf(person),
      avatarAt: person.avatarAt,
      places: person.documentIds.map((id) => ({ id, title: titleOf(id) })),
    }));

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  return {
    everyone,
    /** Si esa persona está conectada ahora; quien mira, siempre (mientras haya canal en vivo). */
    isOnline: (id: string, name: string) =>
      (me()?.id === id && review.presence() !== null) ||
      source.isOnline(id, name),
    /** Quienes tienen abierto ese documento. */
    inDocument: (documentId: string) =>
      everyone().filter((person) =>
        person.places.some((place) => place.id === documentId),
      ),
    /** Pide la lista de documentos: en la página de uno puede no estar y sin ella no hay títulos. */
    loadPlaces: () => void review.loadDocuments(),
  };
}
